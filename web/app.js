/* Radar de fondos · Misión Huascarán (v3, dic-2026)
   Lee data/radar.json y data/fondos.json (los genera el motor cada domingo) y arma cuatro vistas.
   Todo texto externo se pinta con textContent y los enlaces solo si son http(s). */
"use strict";

const PROGRAMAS = ["Educación", "Nutrición", "Salud", "Transversal"];
const CRITERIOS = [
  ["tematica", "Temática", 30, "¿Financia educación, nutrición o salud como las trabaja MH?"],
  ["geografia", "Geografía", 20, "¿Llega a Perú y, mejor aún, a zonas rurales como Áncash?"],
  ["elegibilidad", "Elegibilidad", 25, "¿Una ONG peruana como MH puede postular?"],
  ["institucional", "Encaje institucional", 15, "¿Lo que exige (tamaño, socios, reportes) está al alcance de MH?"],
  ["financiera", "Condiciones financieras", 10, "¿El monto y la modalidad le sirven a MH?"],
];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const HOY = new Date(); HOY.setHours(0, 0, 0, 0);

let R = null, F = [], W = { estado: "", hallazgos: [] }, programa = "Todos";  // W: búsqueda abierta en la web

const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const urlSegura = (u) => (typeof u === "string" && /^https?:\/\//i.test(u) ? u : null);
const enlace = (txt, url, cls) => { const u = urlSegura(url); if (!u) return el("span", cls, txt); const a = el("a", cls, txt); a.href = u; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; };
const fecha = (iso) => { if (!iso) return null; const d = new Date(iso + "T00:00:00"); return isNaN(d) ? null : d; };
const corta = (d) => `${d.getDate()} ${MESES[d.getMonth()]}${d.getFullYear() !== HOY.getFullYear() ? " " + d.getFullYear() : ""}`;
const dias = (d) => Math.round((d - HOY) / 864e5);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function toast(msg) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const t = el("div", "toast", msg); t.setAttribute("role", "status"); document.body.append(t);
  setTimeout(() => t.remove(), 2400);
}

async function copiar(texto, boton, etiqueta) {
  try { await navigator.clipboard.writeText(texto); }
  catch { const ta = el("textarea"); ta.value = texto; document.body.append(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
  boton.textContent = "Copiado"; boton.classList.add("hecho");
  setTimeout(() => { boton.textContent = etiqueta; boton.classList.remove("hecho"); }, 2000);
}

/* ---------- Reglas (las mismas del motor: exportar_listas.py) ---------- */
const puedePostular = (c) => c.componentes.elegibilidad.puntos > 0;
const afinVigente = (c) => puedePostular(c) && ["Alta", "Media"].includes(c.nivel) && c.estado !== "Cerrada";

function chipFecha(c) {
  const cierre = fecha(c.deadline), apertura = fecha(c.apertura);
  if (c.estado === "Cerrada" && cierre) return ["neutra", `Cerró el ${corta(cierre)}`];
  if (cierre && dias(cierre) >= 0) return [dias(cierre) <= 30 ? "urgente" : "neutra", `Cierra el ${corta(cierre)}`];
  if (apertura && dias(apertura) >= 0) return ["abre", `Abre el ${corta(apertura)}`];
  if (/continua/i.test(c.estado)) return ["abre", "Recibe todo el año"];
  return ["neutra", c.estado];
}

function siguientePaso(c) {
  const apertura = fecha(c.apertura), cierre = fecha(c.deadline);
  if (c.estado === "Cerrada") return "Ya cerró. Preparar el próximo ciclo con el calendario de fondos.";
  if (apertura && dias(apertura) >= 0) return `Preparar la postulación antes del ${corta(apertura)}.`;
  if (cierre && dias(cierre) >= 0) return `Decidir si postular: cierra en ${plural(dias(cierre), "día", "días")}.`;
  if (/sin confirmar/i.test(c.estado)) return "Confirmar con la entidad si la ventanilla está abierta.";
  if (/continua/i.test(c.estado)) return "Evaluar si hay un proyecto que encaje y postular cuando esté listo.";
  return "Revisar la convocatoria oficial.";
}

/* Monto con la moneda delante de la primera cifra («USD 50,000 – 100,000 por año»). Si el texto ya trae la moneda, va tal cual. */
function montoTexto(c) {
  if (!c.monto || c.monto === "No especificado") return null;
  if (!c.moneda || c.monto.includes(c.moneda) || /US\$|S\/|€|£/.test(c.monto)) return c.monto;
  return /\d/.test(c.monto) ? c.monto.replace(/\d/, (d) => `${c.moneda} ${d}`) : `${c.monto} (${c.moneda})`;
}

/* Próxima ventana de un fondo recurrente: {inicio, fin, abierta} o null si no tiene mes. */
function ventana(f) {
  if (!f.mes_apertura) return null;
  const a = f.mes_apertura, c = f.mes_cierre || f.mes_apertura;
  const mesHoy = new Date(HOY.getFullYear(), HOY.getMonth(), 1);
  for (const y of [HOY.getFullYear() - 1, HOY.getFullYear(), HOY.getFullYear() + 1]) {
    const inicio = new Date(y, a - 1, 1), fin = new Date(c >= a ? y : y + 1, c - 1, 1);
    if (fin >= mesHoy) return { inicio, fin, abierta: inicio <= mesHoy };
  }
  return null;
}

/* ---------- Carga ---------- */
async function cargar() {
  try {
    const [r, f] = await Promise.all([
      fetch("data/radar.json", { cache: "no-store" }).then((x) => x.json()),
      fetch("data/fondos.json", { cache: "no-store" }).then((x) => x.json()),
    ]);
    R = r; F = f;
    // La búsqueda abierta es opcional: si su archivo no existe, el radar funciona igual.
    W = (await fetch("data/busqueda_web.json", { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null)) || W;
  } catch {
    document.getElementById("estado").textContent = "No se pudieron cargar los datos. Recarga la página.";
    document.getElementById("titular").textContent = "No se pudo leer el radar.";
    return;
  }
  pintarEstado(); pintarSemana(); pintarConvocatorias(); pintarCalendario(); pintarMetodo();
  mostrar((location.hash || "#semana").slice(1), false);
}

function pintarEstado() {
  const gen = new Date(R.generado);
  const proxima = new Date(HOY); proxima.setDate(HOY.getDate() + (7 - HOY.getDay()));  // cada domingo
  const fmt = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "short" });
  const hora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const e = document.getElementById("estado"); e.textContent = "";
  e.append("Última lectura: ", el("b", null, `${fmt.format(gen)}, ${hora.format(gen)}`), `. Próxima: ${fmt.format(proxima)}`);
}

/* ---------- Esta semana ---------- */
function filaConv(c, conPaso = true) {
  const f = el("div", "fila");
  const izq = el("div");
  const org = el("div", "org", c.organizacion);
  if (c.origen === "Búsqueda abierta") org.append(el("span", "chip-origen", "Búsqueda abierta"));
  izq.append(org);
  const nom = el("div", "nom"); nom.append(enlace(c.nombre, c.fuente)); izq.append(nom);
  const det = [montoTexto(c), c.pais].filter(Boolean).join(". ");
  if (det) izq.append(el("div", "det", det + "."));
  if (c.notas) izq.append(el("div", "det", c.notas));
  if (conPaso) { const p = el("div", "paso"); p.append(el("b", null, "Siguiente paso: "), siguientePaso(c)); izq.append(p); }
  const lado = el("div", "lado");
  const af = el("div", "afinidad", String(c.afinidad)); af.append(el("small", null, " /100")); lado.append(af);
  const [cls, txt] = chipFecha(c); lado.append(el("div", "fecha " + cls, txt));
  f.append(izq, lado);
  return f;
}

function filaFondo(f, v) {
  const fila = el("div", "fila");
  const izq = el("div");
  izq.append(el("div", "org", f.entidad));
  const nom = el("div", "nom"); nom.append(enlace(f.fondo, f.url)); izq.append(nom);
  izq.append(el("div", "det", `${f.monto}. Programa: ${f.programa}.`));
  izq.append(el("div", "det", f.ultima_convocatoria + "."));
  const lado = el("div", "lado");
  if (v) {
    const txt = v.abierta ? `Abierta hasta ${MESES_LARGO[v.fin.getMonth()]}` : `Abre en ${MESES_LARGO[v.inicio.getMonth()]}`;
    lado.append(el("div", "fecha " + (v.abierta ? "urgente" : "abre"), txt));
  }
  fila.append(izq, lado);
  return fila;
}

function vacio(caja, texto) { caja.append(el("p", "vacio", texto)); }

/* Fuentes oficiales caídas o con un dato esperado que no apareció: se avisa arriba para que alguien las revise. */
function pintarAlertaFuentes() {
  const oficiales = R.fuentes.filter((f) => f.categoria === "Oficial");
  const caidas = oficiales.filter((f) => !f.ok), revisar = oficiales.filter((f) => f.ok && f.aviso);
  const p = document.getElementById("alerta-fuentes"); p.textContent = "";
  if (!caidas.length && !revisar.length) { p.hidden = true; return; }
  const partes = [];
  if (revisar.length) partes.push(`${plural(revisar.length, "fuente oficial cambió", "fuentes oficiales cambiaron")} o no publicó el dato esperado (${revisar.map((f) => f.fuente).join(", ")})`);
  if (caidas.length) partes.push(`${plural(caidas.length, "no respondió", "no respondieron")} (${caidas.map((f) => f.fuente).join(", ")})`);
  const b = el("button", "link", "Ver el detalle en Cómo funciona"); b.type = "button";
  b.addEventListener("click", () => mostrar("metodo", false));
  p.append(`Revisar: ${partes.join("; ")}. `, b);
  p.hidden = false;
}

function pintarSemana() {
  pintarAlertaFuentes();
  const e = R.embudo || {}, conv = R.convocatorias;
  const afines = conv.filter(afinVigente).sort((a, b) => b.afinidad - a.afinidad);
  const h = document.getElementById("titular"); h.textContent = "";
  if (afines.length) {
    h.append(`De ${e.leidas} publicaciones revisadas, `, el("span", "cifra", afines.length === 1 ? "1 merece" : `${afines.length} merecen`), " tu tiempo esta semana.");
  } else {
    h.append(`De ${e.leidas} publicaciones revisadas, ninguna es para MH esta semana.`);
  }
  document.getElementById("bajada").textContent =
    `El radar leyó ${e.fuentes_oficiales} fuentes oficiales y varios agregadores, y cruzó ${F.length} fondos del calendario con lo que hace MH: educación, nutrición y salud en Áncash.`;

  const pasos = [
    [e.leidas, "publicaciones leídas", `en ${e.fuentes_ok} fuentes, oficiales y agregadores`],
    [e.oficiales, "convocatorias oficiales", "publicadas por la entidad que financia, con bases consultables"],
    [e.postulables, "MH puede postular", "una ONG peruana como MH es elegible"],
    [e.afines_vigentes, "afines y vigentes", "afinidad media o alta y todavía sin cerrar"],
  ];
  const ol = document.getElementById("embudo"); ol.textContent = "";
  pasos.forEach(([n, que, filtro], i) => {
    const li = el("li"); li.style.setProperty("--w", `${[100, 78, 58, 40][i]}%`);
    li.append(el("span", "n", String(n ?? "–")), el("span", "que", que), el("span", "filtro", filtro));
    ol.append(li);
  });
  requestAnimationFrame(() => ol.classList.add("animar"));

  const webAfines = W.hallazgos.filter(afinVigente);
  const banda = document.getElementById("banda-web"); banda.textContent = "";
  if (W.hallazgos.length) {
    const b = el("button", "link", "Ver en Convocatorias"); b.type = "button";
    b.addEventListener("click", () => { mostrar("convocatorias", false); document.getElementById("t-web").scrollIntoView(); });
    banda.append(`Además, la búsqueda abierta en la web encontró ${plural(W.hallazgos.length, "convocatoria", "convocatorias")} fuera de las fuentes vigiladas` +
      `${webAfines.length ? ` (${webAfines.length} afines)` : ""}. `, b);
  }
  banda.hidden = !W.hallazgos.length;

  const dec = document.getElementById("decidir"); dec.textContent = "";
  const decidir = [...afines, ...webAfines.sort((a, b) => b.afinidad - a.afinidad)];
  decidir.forEach((c) => dec.append(filaConv(c)));
  if (!afines.length && !webAfines.length) vacio(dec, "Nada nuevo para decidir. Revisa el calendario: lo que viene se prepara con tiempo.");

  const abre = document.getElementById("abre"); abre.textContent = "";
  // Un fondo que ya está arriba como convocatoria (misma página oficial) no se repite aquí.
  const yaArriba = new Set(decidir.map((c) => c.fuente));
  const proximos = F.map((f) => [f, ventana(f)])
    .filter(([f, v]) => v && !yaArriba.has(f.url) && (v.abierta || (v.inicio - HOY) / 864e5 <= 90))
    .sort((a, b) => a[1].inicio - b[1].inicio);
  proximos.forEach(([f, v]) => abre.append(filaFondo(f, v)));
  if (!proximos.length) vacio(abre, "Ningún fondo del calendario abre en los próximos 90 días.");

  const cerradas = conv.filter((c) => puedePostular(c) && c.estado === "Cerrada").sort((a, b) => b.afinidad - a.afinidad);
  const pas = document.getElementById("pasaron"); pas.textContent = "";
  cerradas.forEach((c) => pas.append(filaConv(c, false)));
  document.getElementById("bloque-pasaron").hidden = !cerradas.length;
}

/* ---------- Convocatorias ---------- */
function filaTSV(c) {
  return [c.nombre, "Detectada", c.organizacion, c.estado, c.afinidad, c.nivel, puedePostular(c) ? "Sí" : "No", c.monto || "", c.moneda || "",
    c.apertura || "", c.deadline || "", c.pais || "", c.justificacion || "", c.elegibilidad || "", c.fuente, c.verificado_el || ""]
    .map((v) => String(v).replace(/[\t\r\n]+/g, " ")).join("\t");
}

function tarjetaConv(c) {
  const d = el("details", "conv");
  const s = el("summary"); const f = filaConv(c);
  f.firstChild.append(el("div", "mas", "Ver por qué"));
  s.append(f); d.append(s);
  const cuerpo = el("div", "cuerpo");
  const comps = el("div", "componentes");
  CRITERIOS.forEach(([k, nombre, max]) => {
    const x = c.componentes[k] || { puntos: 0, razon: "" };
    const comp = el("div", "comp");
    const cab = el("div", "cab"); cab.append(el("span", null, nombre), el("span", null, `${x.puntos}/${max}`));
    const barra = el("div", "barra-c"); const sp = el("span"); sp.style.width = `${Math.max(0, Math.min(100, (x.puntos / max) * 100))}%`; barra.append(sp);
    comp.append(cab, barra, el("div", "razon", x.razon));
    comps.append(comp);
  });
  const ficha = el("div", "ficha"); const dl = el("dl");
  const dato = (k, v) => { if (!v) return; dl.append(el("dt", null, k), el("dd", null, v)); };
  dato("Estado", c.estado);
  dato("Apertura", c.apertura && corta(fecha(c.apertura)));
  dato("Cierre", c.deadline && corta(fecha(c.deadline)));
  dato("Monto", montoTexto(c));
  dato("Quién puede postular", c.elegibilidad);
  dato("Lo que dice la fuente", c.evidencia && `«${c.evidencia}»`);
  dato("Verificado el", c.verificado_el && corta(fecha(c.verificado_el)));
  ficha.append(dl);
  const acc = el("div", "acciones");
  const u = urlSegura(c.fuente);
  if (u) { const a = el("a", "btn lleno", "Abrir la convocatoria oficial"); a.href = u; a.target = "_blank"; a.rel = "noopener noreferrer"; acc.append(a); }
  const b = el("button", "btn", "Copiar para la lista"); b.type = "button";
  b.title = "Copia una fila con las mismas columnas que la lista Convocatorias de SharePoint";
  b.addEventListener("click", () => copiar(filaTSV(c), b, "Copiar para la lista"));
  acc.append(b); ficha.append(acc);
  cuerpo.append(comps, ficha); d.append(cuerpo);
  return d;
}

function pintarConvocatorias() {
  const conv = [...R.convocatorias].sort((a, b) => b.afinidad - a.afinidad);
  const post = conv.filter(puedePostular), desc = conv.filter((c) => !puedePostular(c));
  document.getElementById("n-post").textContent = `(${post.length})`;
  document.getElementById("n-desc").textContent = `(${desc.length})`;
  const lp = document.getElementById("lista-post"); lp.textContent = "";
  post.forEach((c) => lp.append(tarjetaConv(c)));
  const lw = document.getElementById("lista-web"); lw.textContent = "";
  [...W.hallazgos].sort((a, b) => b.afinidad - a.afinidad).forEach((c) => lw.append(tarjetaConv(c)));
  document.getElementById("n-web").textContent = `(${W.hallazgos.length})`;
  document.getElementById("bloque-web").hidden = !W.hallazgos.length;
  if (!post.length) vacio(lp, "Esta semana ninguna convocatoria oficial admite a una ONG peruana.");
  const ld = document.getElementById("lista-desc"); ld.textContent = "";
  desc.forEach((c) => {
    const f = el("div", "fila"); const izq = el("div");
    izq.append(el("div", "org", `${c.organizacion}${c.pais ? " (" + c.pais + ")" : ""}`));
    const nom = el("div", "nom"); nom.append(enlace(c.nombre, c.fuente)); izq.append(nom);
    izq.append(el("div", "motivo", `Por qué no: ${c.componentes.elegibilidad.razon}.`));
    const lado = el("div", "lado"); const [cls, txt] = chipFecha(c); lado.append(el("div", "fecha " + cls, txt));
    f.append(izq, lado); ld.append(f);
  });
}

/* ---------- Calendario ---------- */
function pintarFiltros() {
  const box = document.getElementById("f-programa"); box.textContent = "";
  ["Todos", ...PROGRAMAS].forEach((p) => {
    const n = p === "Todos" ? F.length : F.filter((f) => f.programa === p).length;
    const b = el("button", "chip", `${p} (${n})`); b.type = "button";
    b.setAttribute("aria-pressed", String(p === programa));
    b.addEventListener("click", () => { programa = p; pintarCalendario(); });
    box.append(b);
  });
}

function pintarCalendario() {
  pintarFiltros();
  const lista = F.filter((f) => programa === "Todos" || f.programa === programa);
  const inicio = new Date(HOY.getFullYear(), HOY.getMonth(), 1);
  const mesesDesde = (d) => (d.getFullYear() - inicio.getFullYear()) * 12 + d.getMonth() - inicio.getMonth();

  const box = document.getElementById("linea-tiempo"); box.textContent = "";
  const lt = el("div", "lt"); lt.setAttribute("role", "table"); lt.setAttribute("aria-label", "Ventanas de postulación de los próximos 12 meses");
  lt.append(el("div", "esquina"));
  for (let i = 0; i < 12; i++) {
    const d = new Date(inicio.getFullYear(), inicio.getMonth() + i, 1);
    const m = el("div", "mes" + (i === 0 || d.getMonth() === 0 ? " anio" : ""), MESES[d.getMonth()] + (i === 0 || d.getMonth() === 0 ? " " + d.getFullYear() : ""));
    lt.append(m);
  }
  const conVentana = lista.map((f) => [f, ventana(f)]).filter(([, v]) => v && mesesDesde(v.inicio) < 12)
    .sort((a, b) => a[1].inicio - b[1].inicio);
  const diasMes = new Date(HOY.getFullYear(), HOY.getMonth() + 1, 0).getDate();
  const posHoy = ((HOY.getDate() - 1) / diasMes) * (100 / 12);

  conVentana.forEach(([f, v]) => {
    const nombre = el("div", "nombre"); nombre.setAttribute("role", "button"); nombre.tabIndex = 0;
    nombre.setAttribute("aria-expanded", "false");
    nombre.append(el("b", null, f.entidad), el("span", null, `${f.fondo}. ${f.programa}.`));
    const pista = el("div", "pista");
    const desde = Math.max(0, mesesDesde(v.inicio)), hasta = Math.min(11, mesesDesde(v.fin));
    const barra = el("div", "ventana" + (f.mes_cierre ? " cierre" : ""));
    barra.style.left = `calc(${(desde / 12) * 100}% + 4px)`;
    barra.style.width = `calc(${((hasta - desde + 1) / 12) * 100}% - 8px)`;
    barra.title = `${MESES_LARGO[v.inicio.getMonth()]} a ${MESES_LARGO[v.fin.getMonth()]}`;
    const hoy = el("div", "hoy"); hoy.style.left = `${posHoy}%`;
    pista.append(hoy, barra);
    const detalle = el("div", "detalle"); detalle.hidden = true;
    detalle.append(el("p", null, `Monto: ${f.monto}.`), el("p", null, `Último ciclo: ${f.ultima_convocatoria}.`),
      el("p", null, `Requisitos: ${f.requisitos}.`), el("p", null, `Verificación: ${f.verificacion}.`));
    const pe = el("p"); pe.append(enlace("Abrir la página oficial", f.url)); detalle.append(pe);
    const alternar = () => { detalle.hidden = !detalle.hidden; nombre.setAttribute("aria-expanded", String(!detalle.hidden)); };
    nombre.addEventListener("click", alternar);
    nombre.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); alternar(); } });
    lt.append(nombre, pista, detalle);
  });
  box.append(lt);
  if (!conVentana.length) box.append(el("p", "vacio", "Ningún fondo de este programa tiene fecha en los próximos 12 meses."));

  const cont = lista.filter((f) => !f.mes_apertura);
  document.getElementById("n-continuos").textContent = `(${cont.length})`;
  const cbox = document.getElementById("continuos"); cbox.textContent = "";
  cont.forEach((f) => cbox.append(filaFondo(f, null)));
}

/* ---------- Cómo funciona ---------- */
function pintarMetodo() {
  const e = R.embudo || {};
  const agregadores = R.fuentes.filter((f) => f.categoria !== "Oficial").length;
  const pasos = [
    ["Lee", `Cada domingo revisa ${e.fuentes_oficiales} fuentes oficiales y ${agregadores} agregadores y búsquedas de noticias, y hace una búsqueda abierta en la web con Claude.`],
    ["Verifica", "Solo cuenta como convocatoria lo que publica la entidad que financia, con condiciones que se pueden consultar."],
    ["Puntúa", "Calcula la afinidad con MH en cinco criterios. Si MH no puede postular, la convocatoria queda fuera."],
    ["Envía", "Publica esta web, un feed RSS con lo afín y dos CSV con las columnas de las Listas de SharePoint."],
  ];
  const ol = document.getElementById("pasos"); ol.textContent = "";
  pasos.forEach(([t, d]) => { const li = el("li"); li.append(el("b", null, t), el("span", null, d)); ol.append(li); });

  const base = new URL(".", location.href).href;
  const conexiones = [
    ["Alertas con Power Automate", "Crea un flujo con el desencadenador RSS «Cuando se publica un elemento de fuente» y la acción «Crear elemento» en la lista Convocatorias. Ambos conectores son estándar.", "Copiar enlace del feed", base + "feed.xml", true],
    ["Lista Convocatorias", "En Microsoft Lists: Nueva lista, Desde CSV. Trae 17 columnas: afinidad, fechas, enlace oficial, «Origen» y «Estado de postulación» para seguir el avance.", "Descargar convocatorias.csv", "data/convocatorias.csv", false],
    ["Lista Fondos recurrentes", "El calendario anual en el mismo formato. Se carga una vez y se actualiza cuando cambia un ciclo.", "Descargar fondos.csv", "data/fondos.csv", false],
  ];
  const cx = document.getElementById("conexiones"); cx.textContent = "";
  conexiones.forEach(([t, d, boton, url, esCopia]) => {
    const c = el("div", "conexion"); c.append(el("h3", null, t), el("p", null, d));
    if (esCopia) { const b = el("button", "btn", boton); b.type = "button"; b.addEventListener("click", () => copiar(url, b, boton)); c.append(b); }
    else { const a = el("a", "btn", boton); a.href = url; a.setAttribute("download", ""); c.append(a); }
    cx.append(c);
  });

  const cr = document.getElementById("criterios"); cr.textContent = "";
  CRITERIOS.forEach(([, nombre, max, pregunta]) => {
    const d = el("div", "criterio"); d.append(el("b", null, nombre), el("span", "pts", `${max} pts`), el("span", null, pregunta)); cr.append(d);
  });
  // Umbrales de afinidad de las convocatorias (fuentes_oficiales.afinidad). R.umbrales es otro score: el de pistas y señales.
  const fin = el("div", "criterio"); fin.append(el("b", null, "Lectura"), el("span", "pts", "100"),
    el("span", null, "Alta desde 70, media desde 45. Si la elegibilidad es 0, la afinidad queda en 15 como máximo."));
  cr.append(fin);

  const tf = document.getElementById("fuentes"); tf.textContent = "";
  R.fuentes.forEach((f) => {
    const row = el("div", "fuente");
    row.append(el("span", "punto" + (!f.ok ? " error" : f.aviso ? " aviso" : "")),
      el("span", null, `${f.fuente} (${f.categoria === "Oficial" ? "oficial" : "agregador"})`),
      el("span", "cant", !f.ok ? "No respondió" : f.aviso ? "Revisar" : plural(f.items ?? 0, "ítem", "ítems")));
    if (f.aviso) row.append(el("span", "texto-aviso", f.aviso));
    tf.append(row);
  });
  const wrow = el("div", "fuente");
  const westado = { ok: ["", plural(W.hallazgos.length, "hallazgo", "hallazgos")], piloto: ["", "Piloto"],
    error: [" error", "Falló"], desactivada: [" apagada", "Desactivada"], tope: [" aviso", "Tope del mes"] }[W.estado] || [" apagada", "Sin datos"];
  wrow.append(el("span", "punto" + westado[0]), el("span", null, "Búsqueda abierta en la web (Claude)"), el("span", "cant", westado[1]));
  if (W.detalle) wrow.append(el("span", "texto-aviso neutro", W.detalle));
  tf.append(wrow);
  pintarBusquedaInfo();

  document.getElementById("fuera").textContent =
    `No se muestran ${R.pistas.length} avisos de agregadores ni ${R.senales.length} noticias acumuladas: no son convocatorias verificables. Si alguno interesa, se confirma en la fuente original antes de postular.`;
}

/* Explica la búsqueda abierta: qué hace, cuánto cuesta y cómo se activa. */
function pintarBusquedaInfo() {
  const box = document.getElementById("busqueda-info"); box.textContent = "";
  const p = (t) => box.append(el("p", null, t));
  p("Además de las fuentes fijas, que se leen cada semana, cada dos semanas Claude busca en toda la web convocatorias para los temas de MH, salta las que el radar ya vigila " +
    "y abre la página oficial de cada candidata para copiar la frase que prueba que existe. Claude solo extrae los hechos " +
    "(tema, país, quién puede postular, monto, fechas): la afinidad la calcula el radar con las mismas reglas de siempre.");
  p("Cada hallazgo se marca «Búsqueda abierta». Si solo apareció en una fuente secundaria, su elegibilidad cuenta como no confirmada " +
    "y su afinidad no pasa de 60 hasta revisarla en la web del financiador: es una pista, no una prioridad.");
  if (W.estado === "ok") p(`Última búsqueda: ${W.detalle} Costo estimado: US$${W.costo_estimado_usd ?? "–"}.` +
    (W.gasto_mes ? ` En el mes: US$${W.gasto_mes.usd} de un tope de US$${W.gasto_mes.tope}.` : ""));
  if (W.estado === "piloto") p("Hoy se muestra un piloto hecho por 180DC con Claude. La búsqueda automática se enciende al cargar la clave de la API de Anthropic.");
  if (W.estado === "desactivada" || W.estado === "piloto")
    p("Para activarla: crear una cuenta de MH en platform.claude.com, cargar saldo prepago con la recarga automática apagada, generar una clave y guardarla en GitHub como el secreto ANTHROPIC_API_KEY " +
      "(Settings, Secrets and variables, Actions). Costo: cerca de US$2 por búsqueda, más impuestos (medido el 22-dic-2026). Con una cada dos semanas, unos US$5 al mes. La cuenta es prepago y el radar se detiene solo al llegar a su tope mensual.");
}

/* ---------- Pestañas ---------- */
const VISTAS = ["semana", "convocatorias", "calendario", "metodo"];
function mostrar(v, enfocar = true) {
  if (!VISTAS.includes(v)) v = "semana";
  document.querySelectorAll(".tabs [role=tab]").forEach((t) => {
    const on = t.dataset.vista === v;
    t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
    if (on && enfocar) t.focus();
  });
  VISTAS.forEach((x) => { document.getElementById("v-" + x).hidden = x !== v; });
  if (location.hash.slice(1) !== v) history.replaceState(null, "", "#" + v);
}
document.querySelectorAll(".tabs [role=tab]").forEach((t) => {
  t.addEventListener("click", () => mostrar(t.dataset.vista, false));
  t.addEventListener("keydown", (ev) => {
    const i = VISTAS.indexOf(t.dataset.vista);
    if (ev.key === "ArrowRight") mostrar(VISTAS[(i + 1) % VISTAS.length]);
    if (ev.key === "ArrowLeft") mostrar(VISTAS[(i + VISTAS.length - 1) % VISTAS.length]);
  });
});
window.addEventListener("hashchange", () => mostrar(location.hash.slice(1), false));

cargar();
