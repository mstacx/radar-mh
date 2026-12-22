# Radar de fondos: Misión Huascarán

Cada domingo revisa fuentes oficiales de financiamiento, busca en toda la web con Claude y cruza un calendario de fondos
recurrentes, y deja pasar solo lo que Misión Huascarán (educación, nutrición y salud en Áncash) puede postular.
No contiene datos internos de MH: el pipeline, los aliados y los convenios viven en el Microsoft 365 de MH.

Web: https://mstacx.github.io/radar-mh/ · Traspaso y contingencia: [docs/TRASPASO.md](docs/TRASPASO.md)

## Qué muestra
| Vista | Para qué |
|---|---|
| Esta semana | El embudo de la lectura (leídas → oficiales → MH puede postular → afines y vigentes), lo que hay que decidir, lo que abre en 90 días y lo que cerró sin postular |
| Convocatorias | Fuentes oficiales y búsqueda abierta, con la afinidad desglosada en 5 criterios. Lo que no admite ONG peruanas queda aparte, con el motivo |
| Calendario de fondos | Ventanas de postulación de los próximos 12 meses (incluye los fondos de EE. UU. que MH priorizó) |
| Cómo funciona | Método, estado de cada fuente, búsqueda abierta y enlaces para conectar con Microsoft 365 |

## Cómo funciona
```
Domingo 12:23 Lima ─ GitHub Actions (suele atrasarse unas horas; la lectura queda lista para el lunes)
  ├─ motor/radar_convocatorias.py   7 fuentes oficiales (UE, DAP Australia, República Checa, FCIL Canadá, IAF, Tinker, APC Japón)
  │                                 + agregadores y noticias (quedan fuera de la vista: no son convocatorias verificables)
  │                                 → afinidad MH 0-100 en 5 criterios → web/data/radar.json
  ├─ motor/busqueda_abierta.py      Claude busca en toda la web y lee la página oficial de cada candidata;
  │   (opcional, con costo)         el radar puntúa los hechos con las mismas reglas → web/data/busqueda_web.json
  ├─ motor/exportar_listas.py       → web/data/convocatorias.csv y fondos.csv (columnas de las Listas de SharePoint)
  │                                 → web/feed.xml (solo lo afín, para Power Automate)
  └─ publica web/ en GitHub Pages
```
Pesos, umbrales, temas de búsqueda y topes de costo están en un solo archivo: **`motor/parametros.toml`**.

## Búsqueda abierta en la web (Claude)
- **Qué hace:** con las herramientas de búsqueda y lectura web de la API de Anthropic, Claude busca convocatorias para los temas
  de `parametros.toml`, salta las que el radar ya vigila, abre la página oficial de cada candidata y copia la frase que lo prueba.
  Después convierte su informe en hechos con formato fijo (JSON). **La afinidad no la decide Claude:** la calcula
  `busqueda_abierta.py` con las mismas reglas y pesos del resto del radar. Si una candidata no se pudo confirmar en la página
  del financiador (solo en directorios), su elegibilidad cuenta como no clara y su afinidad no pasa de `tope_sin_pagina_oficial`
  (60 por defecto): queda como pista por verificar, por debajo de lo verificado.
- **Cuándo corre:** cada dos semanas (`dias_entre_busquedas`; la lectura gratuita sigue siendo semanal), o a mano marcando la casilla «búsqueda abierta» en Run workflow. El campo «tema» busca
  un solo tema con límites más chicos (`tema_*` en `parametros.toml`): sirve para una pregunta puntual o para mostrarlo en vivo.
- **Cómo se activa:** guardar una clave de la API de Anthropic como el secreto `ANTHROPIC_API_KEY` del repositorio
  (Settings › Secrets and variables › Actions). Sin la clave, el paso se salta y el radar sigue igual.
- **Costo:** US$2.00 en la primera lectura real (22-dic-2026, 12 búsquedas, Claude Opus 5.6), más impuestos. El costo real de cada lectura, con el acumulado del mes, sale en «Cómo funciona».
- **Frenos de gasto, de afuera hacia adentro:** (1) la cuenta de la API es prepago: con la recarga automática apagada, nunca se
  cobra más de lo cargado; (2) un tope mensual en platform.claude.com › Spending › Spend limits; (3) `tope_mensual_usd` (US$10): el radar
  se salta la búsqueda si el mes no tiene espacio; (4) `tope_lectura_usd` (US$3): corta una lectura larga al terminar el tramo en curso.
- **Piloto:** `motor/piloto/2026-12-05.json` guarda la primera búsqueda abierta, hecha por 180DC con Claude.

## Conectar con Microsoft 365 (sin programar)
| Quiero… | Cómo |
|---|---|
| Crear la lista «Convocatorias» | Microsoft Lists › Nueva lista › Desde CSV › `data/convocatorias.csv` de la web |
| Crear la lista «Fondos recurrentes» | Igual, con `data/fondos.csv` |
| Que lo afín llegue solo a la lista | Power Automate › Flujo automatizado › desencadenador RSS «Cuando se publica un elemento de fuente» con `feed.xml` de la web › acción SharePoint «Crear elemento» en «Convocatorias». Ambos conectores son estándar (sin licencia premium) |

## Mantenimiento
| Quiero… | Dónde |
|---|---|
| Cambiar pesos, umbrales, temas de búsqueda o topes de costo | `motor/parametros.toml` |
| Agregar o actualizar un fondo del calendario | `motor/fondos_recurrentes.py` |
| Agregar una fuente oficial | `motor/fuentes_oficiales.py` (con su verificación en `VERIFICACIONES`) |
| Correr el radar en otro momento | **Actions › Radar MH semanal › Run workflow** |
| Ver si una fuente falló | Pestaña **Cómo funciona** de la web (rojo: no respondió; ámbar: cambió su página), o el historial de **Actions** |
| Traspasar el radar, recuperar un acceso o correrlo sin GitHub | [docs/TRASPASO.md](docs/TRASPASO.md) |

## Correrlo en una PC (Plan B)
En Windows, doble clic en `correr_en_pc.bat` (requiere Python 3.11 o superior). O a mano:
```
python motor/radar_convocatorias.py --web web/data
python motor/busqueda_abierta.py web        # opcional: requiere ANTHROPIC_API_KEY y pip install -r motor/requirements.txt
python motor/exportar_listas.py web
python -m http.server --directory web
```
