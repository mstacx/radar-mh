"""Prueba sin red: simula la API (con una pausa) para ejercitar investigar(), extraer() y puntuar().
Uso: python motor/pruebas/prueba_busqueda.py"""
import json
import os
import sys
import tempfile
from datetime import date
from pathlib import Path
from types import SimpleNamespace as NS

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import busqueda_abierta as b  # noqa: E402

HOY = date(2026, 12, 5)
hechos = {"convocatorias": [{
    "nombre": "Fondo X", "organizacion": "Fundación X", "url_oficial": "https://fx.org/peru", "es_pagina_oficial": True,
    "pais_o_region": "Perú", "foco_geografico": "peru", "programas_mh": ["educacion", "nutricion"],
    "ong_peruana_puede_postular": "si", "requisitos_exigentes": False, "escala_monto": "mediano",
    "monto_texto": "US$20,000", "moneda": "USD", "fecha_apertura": "", "fecha_cierre": "2027-03-01",
    "recibe_todo_el_ano": False, "quien_puede_postular": "ONG peruanas", "evidencia_textual": "We fund NGOs in Peru",
    "razon_tema": "educación y nutrición", "razon_elegibilidad": "ONG peruanas elegibles", "notas": ""}]}


def mensaje(stop, textos, container=None):
    return NS(stop_reason=stop, content=[NS(type="text", text=t) for t in textos], container=container, stop_details=None,
              usage=NS(input_tokens=1000, output_tokens=200, server_tool_use=NS(web_search_requests=3),
                       cache_creation_input_tokens=100_000, cache_read_input_tokens=1_000_000))


class Stream:
    def __init__(self, m):
        self.m = m

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def __iter__(self):
        bloque = NS(type="server_tool_use", name="web_search", input={"query": "fondos ONG Perú"})
        return iter([NS(type="message_start"), NS(type="content_block_stop", content_block=bloque)])

    def get_final_message(self):
        return self.m


class ClienteFalso:
    def __init__(self):
        self.llamadas = []
        secuencia = [mensaje("pause_turn", ["parte 1"], NS(id="cont_1")), mensaje("end_turn", ["parte 2"])]

        def stream(**kw):
            self.llamadas.append(kw)
            return Stream(secuencia.pop(0))

        def create(**kw):
            self.llamadas.append(kw)
            return NS(stop_reason="end_turn", content=[NS(type="text", text=json.dumps(hechos))],
                      usage=NS(input_tokens=500, output_tokens=300))

        self.beta = NS(messages=NS(stream=stream, create=create))


f = ClienteFalso()
uso = b.uso_nuevo()
informe = b.investigar(f, ["tema"], ["Conocida"], HOY, uso)
assert informe == "parte 1\nparte 2" and uso["busquedas"] == 6
segunda = f.llamadas[1]
assert segunda["messages"][-1]["role"] == "assistant" and segunda["container"] == "cont_1", "la pausa no se retomó bien"

assert abs(b.costo_usd(uso) - (2000 * 4 + 400 * 20 + 200_000 * 5 + 2_000_000 * 0.2) / 1e6 - 0.06) < 1e-9, "el costo debe contar la caché"

hs = b.extraer(f, informe, uso)
ficha = b.puntuar(hs[0], HOY)
assert ficha["afinidad"] == 97 and ficha["nivel"] == "Alta" and ficha["estado"] == "Abierta"
sin_oficial = b.puntuar(dict(hs[0], es_pagina_oficial=False), HOY)
assert sin_oficial["componentes"]["elegibilidad"]["puntos"] == 12, "sin página oficial la elegibilidad cuenta como no clara"
assert sin_oficial["afinidad"] == 60 and sin_oficial["nivel"] == "Media", "sin página oficial la afinidad no pasa del tope"
assert b.puntuar(dict(hs[0], ong_peruana_puede_postular="no"), HOY)["afinidad"] == 15, "tope si MH no es elegible"
assert not b.combinar([], [ficha], {"fx.org"}, HOY), "lo que el radar ya vigila no se duplica"
# El mismo fondo con otro nombre no se duplica; dos programas distintos de una fundación sí se conservan.
otro = b.puntuar(dict(hs[0], nombre="Programa X 2027", url_oficial="https://fx.org/grants"), HOY)
r = b.combinar([dict(ficha, primera_vez="2026-12-01", ultima_vez="2026-12-01")], [otro], set(), HOY)
assert len(r) == 1 and r[0]["primera_vez"] == "2026-12-01" and r[0]["nombre"] == "Programa X 2027", "se duplicó"
assert len(b.combinar([], [ficha, otro], set(), HOY)) == 2, "se perdió un programa"

# Sin enlace, sin prueba, cerrada o no elegible: no se publica. Lo anterior sin sustento también sale.
malas = [dict(hs[0], nombre="A", url_oficial=""), dict(hs[0], nombre="B", evidencia_textual=""),
         dict(hs[0], nombre="C", fecha_cierre="2026-12-01"), dict(hs[0], nombre="D", ong_peruana_puede_postular="no")]
assert not b.combinar([], [b.puntuar(m, HOY) for m in malas], set(), HOY), "se publicó algo sin sustento"
assert not b.combinar([dict(b.puntuar(malas[1], HOY), ultima_vez=HOY.isoformat())], [], set(), HOY)

# Un solo tema usa los límites chicos.
t = ClienteFalso()
b.investigar(t, ["tema"], [], HOY, b.uso_nuevo(), un_tema=True)
assert t.llamadas[0]["tools"][0]["max_uses"] == b.BUSQUEDA["tema_max_busquedas"] < f.llamadas[0]["tools"][0]["max_uses"]
assert t.llamadas[0]["output_config"]["task_budget"]["total"] >= 20_000, "la API exige 20,000 como mínimo"

# Tope por lectura: si se alcanza, no pide otro tramo aunque la API quiera continuar.
b.BUSQUEDA["tope_lectura_usd"] = 0.5
g = ClienteFalso()
b.investigar(g, ["tema"], [], HOY, b.uso_nuevo())
assert len(g.llamadas) == 1, "siguió gastando después del tope"

# Una extracción cortada o fuera de esquema no se guarda.
g.beta.messages.create = lambda **kw: NS(stop_reason="schema_enforcement_failed", content=[], usage=NS(input_tokens=1, output_tokens=1))
try:
    b.extraer(g, "x", b.uso_nuevo())
    raise SystemExit("aceptó una extracción inválida")
except RuntimeError:
    pass

# Cada dos semanas: a los 7 días no toca, a los 13-14 sí (GitHub atrasa las corridas), y sin fecha anterior también.
assert not b.toca_buscar({"ultima_completa": "2026-11-28"}, HOY)
assert b.toca_buscar({"ultima_completa": "2026-11-22"}, HOY) and b.toca_buscar({"ultima_completa": "2026-11-21"}, HOY)
assert b.toca_buscar({}, HOY)
with tempfile.TemporaryDirectory() as t:
    d = Path(t) / "data"
    d.mkdir()
    (d / "radar.json").write_text('{"convocatorias": []}', encoding="utf-8")
    (d / "fondos.json").write_text("[]", encoding="utf-8")
    antes = json.dumps({"estado": "ok", "ultima_completa": date.today().isoformat(), "hallazgos": [ficha]})
    (d / b.SALIDA).write_text(antes, encoding="utf-8")
    os.environ["ANTHROPIC_API_KEY"], sys.argv = "clave-de-prueba", ["x", t, "--programada"]
    b.main()
    assert (d / b.SALIDA).read_text(encoding="utf-8") == antes, "la semana que no toca no debe cambiar nada"

# Tope mensual: se salta sin llamar a la API y conserva los hallazgos.
with tempfile.TemporaryDirectory() as t:
    d = Path(t) / "data"
    d.mkdir()
    (d / "radar.json").write_text('{"convocatorias": []}', encoding="utf-8")
    (d / "fondos.json").write_text("[]", encoding="utf-8")
    mes = f"{date.today():%Y-%m}"
    (d / b.SALIDA).write_text(json.dumps({"gasto_mes": {"mes": mes, "usd": 14.9}, "hallazgos": [ficha]}), encoding="utf-8")
    os.environ["ANTHROPIC_API_KEY"], sys.argv = "clave-de-prueba", ["x", t]
    b.main()
    out = json.loads((d / b.SALIDA).read_text(encoding="utf-8"))
    assert out["estado"] == "tope" and len(out["hallazgos"]) == 1 and out["gasto_mes"]["usd"] == 14.9
print("OK: topes de gasto, costo con caché, sin duplicados; retomada, extracción, puntaje y deduplicación")
