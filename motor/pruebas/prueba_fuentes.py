"""Prueba sin red del lector del DAP: ciclo abierto, terminado y página con un texto desconocido.
Uso:  python motor/pruebas/prueba_fuentes.py"""
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fuentes_oficiales as f

HOY = date(2026, 12, 22)
f.RECOLECTORES = [r for r in f.RECOLECTORES if r[0].startswith("Australia")]
CASOS = [
    ("The 2027-28 call for applications is open. DEADLINE: Sunday 7 November 2027 up to AUD 20,000", "Abierta", False),
    ("The 2026-27 call for applications has finalised. THE RESULTS WILL BE ANNOUNCED IN JANUARY 2027. up to AUD 20,000", "Cerrada", False),
    ("The 2026-27 call for applications is now closed.", "Cerrada", False),
    ("The 2026-27 call for applications. DEADLINE: Sunday 8 November 2026", "Cerrada", False),
    ("The 2027-28 call for applications will be announced soon.", "Sin confirmar", True),
]
for texto, esperado, avisa in CASOS:
    f.leer = lambda url, timeout=45, t=texto: (t, t)
    (c,), (e,) = f.recolectar(HOY)
    assert c["estado"] == esperado and bool(e.get("aviso")) == avisa, (texto, c["estado"], e)
print("OK: DAP abierto, terminado y sin dato")
