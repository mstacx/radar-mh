"""Lee parametros.toml: el único lugar donde se ajustan pesos, umbrales y la búsqueda abierta."""
import tomllib
from pathlib import Path

P = tomllib.loads(Path(__file__).with_name("parametros.toml").read_text(encoding="utf-8"))
AFINIDAD = P["afinidad"]
EXPORTES = P["exportes"]
BUSQUEDA = P["busqueda_abierta"]
assert sum(AFINIDAD["pesos"].values()) == 100, "parametros.toml: los pesos de afinidad deben sumar 100"
