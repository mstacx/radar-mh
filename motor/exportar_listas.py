"""
Exporta lo que el Radar encontró en formatos que Microsoft 365 lee sin programar:

  web/data/convocatorias.csv   → lista de SharePoint «Convocatorias» (Microsoft Lists › Crear lista › Desde CSV)
  web/data/fondos.csv          → lista de SharePoint «Fondos recurrentes»
  web/feed.xml                 → feed RSS solo con lo afín: Power Automate (conector RSS, estándar) crea un
                                 elemento en la lista «Convocatorias» por cada novedad
  web/data/radar.json          → se le agrega "embudo" (leídas → oficiales → MH puede postular → afines vigentes)
                                 y el resumen de la búsqueda abierta (data/busqueda_web.json, si existe)
  web/data/fondos.json         → calendario de fondos, regenerado desde fondos_recurrentes.py

Uso:  python motor/exportar_listas.py web      (después de radar_convocatorias.py --web web/data)
Solo biblioteca estándar.
"""
import csv
import json
import sys
from datetime import date, datetime, timezone
from email.utils import format_datetime
from pathlib import Path
from xml.sax.saxutils import escape

from fondos_recurrentes import FONDOS
from parametros import EXPORTES

URL_WEB = EXPORTES["url_web"]

NIVELES_AFINES = {"Alta", "Media"}
CAMPOS_FONDO = ["fondo", "entidad", "tipo", "programa", "monto", "mes_apertura", "mes_cierre", "ultima_convocatoria",
                None, "requisitos", "verificacion", "url"]


def puede_postular(c):
    return c["componentes"]["elegibilidad"]["puntos"] > 0


def es_afin_vigente(c):
    return puede_postular(c) and c.get("nivel") in NIVELES_AFINES and c.get("estado") != "Cerrada"


def proxima_apertura(mes, hoy):
    if not mes:
        return None
    anio = hoy.year if mes >= hoy.month else hoy.year + 1
    return date(anio, mes, 1)


def embudo(radar):
    conv = radar["convocatorias"]
    return {
        "leidas": sum(f.get("items") or 0 for f in radar["fuentes"] if f.get("ok")),
        "fuentes_ok": sum(1 for f in radar["fuentes"] if f.get("ok")),
        "fuentes_oficiales": sum(1 for f in radar["fuentes"] if f.get("categoria") == "Oficial"),
        "oficiales": len(conv),
        "postulables": sum(1 for c in conv if puede_postular(c)),
        "afines_vigentes": sum(1 for c in conv if es_afin_vigente(c)),
        "cerradas_afines": sum(1 for c in conv if puede_postular(c) and c.get("estado") == "Cerrada"),
    }


def escribir_csv(ruta, encabezados, filas):
    with ruta.open("w", encoding="utf-8-sig", newline="") as f:  # BOM: Excel y Lists leen bien las tildes
        w = csv.writer(f)
        w.writerow(encabezados)
        w.writerows(filas)


def main(web: Path):
    hoy = date.today()
    datos = web / "data"
    radar = json.loads((datos / "radar.json").read_text(encoding="utf-8"))
    fondos = [{c: v for c, v in zip(CAMPOS_FONDO, f) if c} for f in FONDOS]
    (datos / "fondos.json").write_text(json.dumps(fondos, ensure_ascii=False), encoding="utf-8")

    radar["embudo"] = embudo(radar)
    ruta_web = datos / "busqueda_web.json"
    web_hallazgos = json.loads(ruta_web.read_text(encoding="utf-8")).get("hallazgos", []) if ruta_web.exists() else []
    radar["embudo"]["web_encontradas"] = len(web_hallazgos)
    radar["embudo"]["web_afines"] = sum(1 for c in web_hallazgos if es_afin_vigente(c))
    (datos / "radar.json").write_text(json.dumps(radar, ensure_ascii=False), encoding="utf-8")

    # Las convocatorias de la búsqueda abierta van en las mismas salidas, marcadas en la columna «Origen».
    conv = sorted(radar["convocatorias"] + web_hallazgos, key=lambda c: -c["afinidad"])
    escribir_csv(datos / "convocatorias.csv",
                 ["Título", "Estado de postulación", "Organización", "Estado", "Afinidad", "Nivel", "MH puede postular", "Monto", "Moneda",
                  "Apertura", "Cierre", "País", "Por qué", "Elegibilidad", "Enlace", "Verificado el", "Origen"],
                 [[c["nombre"], "Detectada", c["organizacion"], c["estado"], c["afinidad"], c["nivel"],
                   "Sí" if puede_postular(c) else "No", c.get("monto") or "", c.get("moneda") or "",
                   c.get("apertura") or "", c.get("deadline") or "", c.get("pais") or "",
                   c.get("justificacion") or "", c.get("elegibilidad") or "", c["fuente"], c.get("verificado_el") or "",
                   c.get("origen") or "Fuente oficial vigilada"]
                  for c in conv])
    escribir_csv(datos / "fondos.csv",
                 ["Fondo", "Entidad", "Tipo", "Programa", "Monto", "Mes de apertura", "Mes de cierre",
                  "Última convocatoria", "Requisitos", "Verificación", "Enlace"],
                 [[f["fondo"], f["entidad"], f["tipo"], f["programa"], f["monto"], f.get("mes_apertura") or "",
                   f.get("mes_cierre") or "", f["ultima_convocatoria"], f["requisitos"], f["verificacion"], f["url"]]
                  for f in fondos])

    # Feed: convocatorias afines vigentes + fondos que abren en los próximos 60 días
    ahora = format_datetime(datetime.now(timezone.utc))
    items = []
    for c in conv:
        if es_afin_vigente(c):
            fecha = c.get("deadline") or c.get("apertura") or "sin fecha publicada"
            prefijo = "Búsqueda abierta: " if c.get("origen") == "Búsqueda abierta" else ""
            items.append((f"{prefijo}{c['organizacion']}: {c['nombre']}", c["fuente"],
                          f"Afinidad {c['afinidad']}/100 ({c['nivel']}). Estado: {c['estado']}. Fecha: {fecha}. "
                          f"{c.get('justificacion') or ''}", f"conv-{c['id']}"))  # estable: si cambia el estado no se duplica en la lista
    ya = {enlace for _, enlace, _, _ in items}  # un fondo que ya entró como convocatoria (misma página oficial) no se repite
    for f in fondos:
        ap = proxima_apertura(f.get("mes_apertura"), hoy)
        if ap and 0 <= (ap - hoy).days <= EXPORTES["dias_abre_pronto_feed"] and f["url"] not in ya:
            items.append((f"Abre pronto: {f['entidad']}: {f['fondo']}", f["url"],
                          f"Apertura típica: {ap:%m/%Y}. Monto: {f['monto']}. {f['ultima_convocatoria']}.",
                          f"fondo-{f['entidad']}-{f['fondo']}-{ap.isoformat()}"))
    xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<rss version="2.0"><channel>',
           "<title>Radar MH: lo que MH puede postular</title>", f"<link>{URL_WEB}</link>",
           "<description>Convocatorias afines y vigentes, y fondos que abren en los próximos 60 días.</description>",
           "<language>es</language>", f"<lastBuildDate>{ahora}</lastBuildDate>"]
    for titulo, enlace, desc, guid in items:
        xml += ["<item>", f"<title>{escape(titulo)}</title>", f"<link>{escape(enlace)}</link>",
                f"<description>{escape(desc)}</description>", f'<guid isPermaLink="false">{escape(guid)}</guid>',
                f"<pubDate>{ahora}</pubDate>", "</item>"]
    xml.append("</channel></rss>")
    (web / "feed.xml").write_text("\n".join(xml), encoding="utf-8")

    e = radar["embudo"]
    print(f"Embudo: {e['leidas']} leídas → {e['oficiales']} oficiales → {e['postulables']} MH puede postular → "
          f"{e['afines_vigentes']} afines vigentes ({e['cerradas_afines']} cerradas)")
    print(f"Búsqueda abierta: {e['web_encontradas']} hallazgos, {e['web_afines']} afines vigentes")
    print(f"Exportado: convocatorias.csv ({len(conv)}), fondos.csv ({len(fondos)}), feed.xml ({len(items)} ítems)")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "web"))
