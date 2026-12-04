# Radar de fondos: Misión Huascarán

Cada lunes revisa fuentes oficiales de financiamiento y el calendario de fondos recurrentes, y deja pasar solo lo que Misión Huascarán (educación, nutrición y salud en Áncash) puede postular. No contiene datos internos de MH: el pipeline, los aliados y los convenios viven en el Microsoft 365 de MH.

Web: https://mstacx.github.io/radar-mh/

## Qué muestra
| Vista | Para qué |
|---|---|
| Esta semana | El embudo de la lectura (leídas → oficiales → MH puede postular → afines y vigentes), lo que hay que decidir, lo que abre en 90 días y lo que cerró sin postular |
| Convocatorias | Solo fuentes oficiales, con la afinidad desglosada en 5 criterios. Lo que no admite ONG peruanas queda aparte, con el motivo |
| Calendario de fondos | Ventanas de postulación de los próximos 12 meses (incluye los fondos de EE. UU. que MH priorizó) |
| Cómo funciona | Método, fuentes de la lectura y enlaces para conectar con Microsoft 365 |

## Cómo funciona
```
Lunes 06:00 Lima ─ GitHub Actions
  ├─ motor/radar_convocatorias.py   7 fuentes oficiales (UE, DAP Australia, República Checa, FCIL Canadá, IAF, Tinker, APC Japón)
  │                                 + agregadores y noticias (quedan fuera de la vista: no son convocatorias verificables)
  │                                 → afinidad MH 0-100 en 5 criterios → web/data/radar.json
  ├─ motor/exportar_listas.py       → web/data/convocatorias.csv y fondos.csv (columnas de las Listas de SharePoint)
  │                                 → web/feed.xml (solo lo afín, para Power Automate)
  └─ publica web/ en GitHub Pages
```

## Conectar con Microsoft 365 (sin programar)
| Quiero… | Cómo |
|---|---|
| Crear la lista «Convocatorias» | Microsoft Lists › Nueva lista › Desde CSV › `https://mstacx.github.io/radar-mh/data/convocatorias.csv` |
| Crear la lista «Fondos recurrentes» | Igual, con `data/fondos.csv` |
| Que lo afín llegue solo a la lista | Power Automate › Flujo automatizado › desencadenador RSS «Cuando se publica un elemento de fuente» con `https://mstacx.github.io/radar-mh/feed.xml` › acción SharePoint «Crear elemento» en «Convocatorias». Ambos conectores son estándar (sin licencia premium) |

## Mantenimiento
| Quiero… | Dónde |
|---|---|
| Agregar o actualizar un fondo del calendario | `motor/fondos_recurrentes.py` |
| Agregar una fuente oficial | `motor/fuentes_oficiales.py` |
| Cambiar palabras clave o pesos | `motor/radar_convocatorias.py` › `KEYWORDS` |
| Correr el radar fuera del lunes | **Actions › Radar MH semanal › Run workflow** |
| Ver si una fuente falló | Pestaña **Cómo funciona** de la web (punto rojo), o el historial de **Actions** |

Si una fuente falla, el radar sigue con las demás y conserva la última lectura exitosa de esa fuente, con una nota.
GitHub desactiva los flujos programados después de 60 días sin actividad en el repositorio. Si pasa, basta con presionar *Enable workflow* en **Actions**.

## Correrlo en una PC
```
python motor/radar_convocatorias.py --web web/data
python motor/exportar_listas.py web
python -m http.server --directory web
```
