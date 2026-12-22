# Traspaso del radar a Misión Huascarán y plan de contingencia

Este documento explica cómo el radar pasa a ser de Misión Huascarán (MH), quién lo cuida y qué hacer si algo
falla, incluido olvidar una contraseña. **No contiene contraseñas ni claves:** esas nunca se escriben en el
repositorio.

## 1. Qué cuentas necesita el radar

| Cuenta | Para qué | Dueña | Costo |
|---|---|---|---|
| **Organización de GitHub de MH** (por ejemplo `misionhuascaran`) | Guarda el código, corre el radar cada domingo (Actions) y publica la web (Pages) | MH, con **dos** propietarios | S/ 0 (plan gratuito, repositorio público) |
| **Organización de MH en la plataforma de Claude** (platform.claude.com) | Da la clave de la API para la búsqueda abierta con Claude | MH, con **dos** administradores | Unos US$5 al mes con impuestos (una búsqueda cada dos semanas). Prepago, con tope mensual |
| **Correo institucional compartido** (por ejemplo `fondos@misionhuascaran.org.pe`) | Correo de registro y de recuperación de las dos cuentas anteriores; recibe los avisos de falla | MH (Microsoft 365) | Incluido en Microsoft 365 |

**Regla de oro:** ninguna cuenta depende de una sola persona. Cada una tiene dos dueños y un correo de
recuperación institucional, que no se va cuando una persona deja MH.

## 2. Pasos del traspaso (una sola vez, unos 30 minutos)

| # | Paso | Quién | Dónde |
|---|---|---|---|
| 1 | Crear el correo compartido `fondos@…` en Microsoft 365 y darle acceso al responsable y a su respaldo | Administrador de M365 de MH | Centro de administración de Microsoft 365 |
| 2 | Crear dos cuentas personales de GitHub (responsable y respaldo) con su correo de MH y **activar la verificación en dos pasos** | Cada persona | github.com › Settings › Password and authentication |
| 3 | Guardar los **códigos de recuperación** de cada cuenta en el gestor de contraseñas de MH o impresos en sobre cerrado | Cada persona | Ver § 4 |
| 4 | Crear la organización gratuita de GitHub de MH, con el correo `fondos@…` como correo de facturación, y nombrar **propietarios** a las dos personas | Responsable | github.com › Your organizations › New organization |
| 5 | Transferir el repositorio `radar-mh` a la organización | Dueño actual (180DC) | Repositorio › Settings › Danger zone › Transfer |
| 6 | En el repositorio transferido: activar Pages (Source: GitHub Actions) y revisar que Actions esté activo | Responsable | Settings › Pages y pestaña Actions |
| 7 | Actualizar `url_web` en `motor/parametros.toml` a la nueva dirección y correr «Run workflow» | Responsable (o Claude) | GitHub |
| 8 | Actualizar la dirección del feed en el flujo de Power Automate y en las Listas | Responsable | Power Automate |
| 9 | (Búsqueda abierta) Crear la organización de MH en la plataforma de Claude, con dos administradores. Cargar saldo prepago, dejar **apagada la recarga automática** (auto-reload) y fijar un **tope de gasto mensual** de US$10. Crear una clave llamada `radar-mh-github` | Responsable | platform.claude.com › Spending |
| 10 | Guardar la clave **solo** como secreto del repositorio `ANTHROPIC_API_KEY` y no copiarla en ningún otro lugar | Responsable | Settings › Secrets and variables › Actions |
| 11 | Retirar a 180DC como colaborador y firmar el acta de traspaso | Responsable y 180DC | Settings › Collaborators |

Después del paso 5, GitHub redirige la dirección vieja del repositorio, pero **la web cambia de dirección**
(de `mstacx.github.io/radar-mh` a `<organización>.github.io/radar-mh`). Por eso existen los pasos 7 y 8.

## 3. Plan de contingencia

| Qué pasa | Cómo se nota | Qué hacer |
|---|---|---|
| **Alguien olvida su contraseña de GitHub** | No puede entrar | «Forgot password» en github.com: el enlace llega a su correo de MH. Con verificación en dos pasos, además pide el código del celular o un código de recuperación |
| **Alguien pierde el celular de la verificación en dos pasos** | No puede completar el ingreso | Usar uno de sus **códigos de recuperación** (§ 4). Si no los tiene, el **otro propietario** sigue administrando la organización y GitHub Support evalúa la recuperación de la cuenta personal |
| **El responsable deja MH** | — | El respaldo lo retira de la organización, nombra un nuevo propietario y rota la clave de Anthropic (crear una nueva, reemplazar el secreto y borrar la anterior) |
| **Nadie con acceso queda en MH** | — | El correo `fondos@…` sigue siendo de MH: con él se recupera la cuenta de Anthropic y se contacta a GitHub Support para recuperar la organización. Por eso la regla de dos propietarios es obligatoria |
| **Se filtra la clave de Anthropic** | Gasto inesperado o aviso de Anthropic | Revocar la clave en platform.claude.com, crear otra y reemplazar el secreto. El tope de gasto limita el daño |
| **Se acaba el saldo o el tope de Anthropic** | La fila «Búsqueda abierta» queda en rojo (sin saldo) o en ámbar («Tope del mes») | El radar sigue funcionando sin búsqueda abierta y nadie recibe un cobro extra. Recargar saldo, o esperar al mes siguiente |
| **Una fuente oficial cambia su página** | La fuente queda en ámbar en «Cómo funciona» | Revisar la página a mano; si cambió, ajustar su lector en `motor/fuentes_oficiales.py` (con ayuda de Claude) |
| **La corrida semanal falla** | Correo de GitHub «Run failed» al responsable | Pestaña Actions › Radar MH semanal › Run workflow. No usar «Re-run» |
| **GitHub pausa el flujo por inactividad** | La web deja de actualizarse | Actions › Enable workflow |
| **GitHub deja de estar disponible para MH** | — | **Plan B:** el código usa Python estándar y corre en cualquier PC. En Windows, doble clic en `correr_en_pc.bat`; la web queda en la carpeta `web/` y se puede publicar en otro servicio (por ejemplo, Azure Static Web Apps) |

## 4. Dónde guardar las credenciales

- **Contraseñas:** en un gestor de contraseñas de la organización, con acceso del responsable y del respaldo.
  Nunca en el repositorio, en un correo o en una hoja de cálculo compartida.
- **Códigos de recuperación de GitHub:** en el gestor de contraseñas y, además, impresos en un sobre cerrado
  guardado por la dirección de MH.
- **Clave de Anthropic:** solo como secreto de GitHub. Si hace falta usarla en otro lado, se crea otra clave.
- **Inventario de cuentas:** una tabla interna de MH (no pública) con cada cuenta, sus dos dueños, el correo de
  recuperación y la fecha de la última revisión. Se revisa cada semestre.

## 5. Mantenimiento

| Tarea | Frecuencia | Responsable |
|---|---|---|
| Revisar la portada «Esta semana» | Cada lunes | Equipo de fondos |
| Revisar fuentes en rojo o ámbar en «Cómo funciona» | Mensual | Responsable del sistema |
| Revisar el gasto de la búsqueda abierta («Cómo funciona» y platform.claude.com) y que la recarga automática siga apagada | Mensual | Responsable del sistema |
| Actualizar el calendario (`motor/fondos_recurrentes.py`) | 1 o 2 veces al año | Responsable del sistema, con Claude |
| Calibrar pesos y umbrales (`motor/parametros.toml`) | Una vez al año, o al ver que el orden no calza | Dueño de los datos |
| Revisar quién tiene acceso a GitHub y a Anthropic | Cada semestre | Dueño de los datos |
