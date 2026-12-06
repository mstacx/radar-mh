@echo off
REM Plan B: correr el radar en una PC con Windows si GitHub no estuviera disponible.
REM Requiere Python 3.11 o superior (python.org). Doble clic para ejecutar.
cd /d "%~dp0"
python motor\radar_convocatorias.py --web web\data
if exist motor\requirements.txt python -m pip install --quiet -r motor\requirements.txt
python motor\busqueda_abierta.py web
python motor\exportar_listas.py web
echo.
echo Listo. Para ver la web: python -m http.server --directory web  y abrir http://localhost:8000
pause
