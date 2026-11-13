import { CONFIG } from "./config.js";
import { Datos, modoDemo, fechaISO } from "./datos.js";

const $ = (s, r = document) => r.querySelector(s);
const app = $("#app");
const hoja = $("#hoja");
const est = {
  vista: localStorage.getItem("agenda-vista") || "hoy",
  citas: [], tareas: [], notas: [],
  mes: new Date(), diaSel: fechaISO(new Date()),
  filtroTareas: "pendientes", buscarTareas: "", buscarNotas: "",
  primera: { citas: true, tareas: true, notas: true },
  notaAbierta: null,
};
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const RECORDATORIOS = [[0, "Sin aviso"], [10, "10 minutos antes"], [30, "30 minutos antes"], [60, "1 hora antes"], [120, "2 horas antes"], [1440, "1 día antes"]];
const COLORES = ["amarillo", "azul", "verde", "rosa", "blanco"];

// ------------------------------------------------------------------ utilidades
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const p2 = (n) => String(n).padStart(2, "0");
const hora = (ms) => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const hora12 = (ms) => { const d = new Date(ms); let h = d.getHours(); const am = h < 12 ? "a. m." : "p. m."; h = h % 12 || 12; return `${h}:${p2(d.getMinutes())} ${am}`; };
const diaDe = (ms) => fechaISO(new Date(ms));
const deISO = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
const nombre = (correo) => correo === "ambos" ? "Ambos" : (Datos.miembros.find((m) => m.correo === correo)?.nombre || (correo || "").split("@")[0]);
const soyYo = (correo) => correo === Datos.usuario?.correo;
function fechaLarga(iso) {
  const d = deISO(iso), hoy = fechaISO(new Date());
  const man = new Date(); man.setDate(man.getDate() + 1);
  const pre = iso === hoy ? "Hoy, " : iso === fechaISO(man) ? "Mañana, " : "";
  return pre + `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
}
function haceCuanto(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return "hace un momento";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  const d = new Date(ms); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
}
function aviso(txt, tipo = "") {
  const el = document.createElement("div");
  el.className = "aviso " + tipo; el.textContent = txt;
  $("#avisos").appendChild(el);
  setTimeout(() => el.remove(), 4200);
}
function chipPara(para) {
  if (para === "ambos") return `<span class="chip ambos">Ambos</span>`;
  return `<span class="chip ${soyYo(para) ? "yo" : ""}">${soyYo(para) ? "Yo" : esc(nombre(para))}</span>`;
}

// ------------------------------------------------------------------ entrada
function pantallaEntrada(error = "") {
  app.innerHTML = `
  <div class="entrada"><form id="f-entrar" autocomplete="on">
    <div class="logo-grande">GDC</div>
    <h1>${esc(CONFIG.nombreApp)}</h1>
    <p>Agenda, tareas y notas en común, en tiempo real.</p>
    ${modoDemo ? `<div class="demo-aviso"><b>Modo demostración.</b> Entre como <b>miguel@geodatum.do</b> o <b>gerente@geodatum.do</b> con cualquier clave. Los datos quedan solo en este navegador.</div>` : ""}
    <label class="campo"><span>Correo</span><input name="correo" type="email" required autocomplete="username" inputmode="email"></label>
    <label class="campo"><span>Clave</span><input name="clave" type="password" ${modoDemo ? "" : "required"} autocomplete="current-password"></label>
    <div class="error">${esc(error)}</div>
    <button class="btn ancho">Entrar</button>
    ${modoDemo ? "" : `<button type="button" class="enlace" id="olvide">Olvidé mi clave</button>`}
  </form></div>`;
  $("#f-entrar").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, b = f.querySelector(".btn");
    b.disabled = true; b.textContent = "Entrando…";
    try { await Datos.entrar(f.correo.value, f.clave.value); arrancar(); }
    catch (err) { pantallaEntrada(err.message || String(err)); }
  };
  const ol = $("#olvide");
  if (ol) ol.onclick = async () => {
    const c = $("#f-entrar").correo.value;
    if (!c) return aviso("Escriba su correo primero.");
    try { await Datos.cambiarClaveOlvidada(c); aviso("Le enviamos un correo para cambiar la clave."); } catch { aviso("No se pudo enviar el correo."); }
  };
}

// ------------------------------------------------------------------ estructura principal
const VISTAS = [["hoy", "☀", "Hoy"], ["calendario", "▦", "Agenda"], ["tareas", "✓", "Tareas"], ["notas", "✎", "Notas"]];

function marco() {
  app.innerHTML = `
  <header class="cabecera">
    <h1 id="cab-titulo"></h1>
    <span id="red" title="Conexión"></span>
    <button class="icono-btn" id="btn-menu" aria-label="Menú">☰</button>
  </header>
  <main id="contenido"></main>
  <button class="fab" id="fab" aria-label="Agregar">+</button>
  <nav class="nav">${VISTAS.map(([v, i, t]) => `<button data-v="${v}"><b>${i}</b>${t}<span class="cuenta" data-c="${v}" hidden></span></button>`).join("")}</nav>`;
  app.querySelectorAll(".nav button").forEach((b) => b.onclick = () => { est.vista = b.dataset.v; localStorage.setItem("agenda-vista", est.vista); pintar(); window.scrollTo(0, 0); });
  $("#fab").onclick = () => ({ hoy: () => menuAgregar(), calendario: () => editarCita(null, est.diaSel), tareas: () => editarTarea(null), notas: () => editarNota(null) }[est.vista])();
  $("#btn-menu").onclick = menu;
  const red = () => { const r = $("#red"); if (r) r.innerHTML = `<span class="estado-red ${navigator.onLine ? "" : "fuera"}"></span>`; r.title = navigator.onLine ? "En línea" : "Sin conexión: los cambios se guardan y suben al volver la señal"; };
  window.addEventListener("online", () => { red(); aviso("Conexión recuperada: sincronizando."); });
  window.addEventListener("offline", () => { red(); aviso("Sin conexión. Puede seguir trabajando; se sincroniza al volver la señal.", "oro"); });
  red();
}

function pintar() {
  const titulos = { hoy: "Hoy", calendario: "Agenda", tareas: "Tareas", notas: "Notas en común" };
  $("#cab-titulo").innerHTML = `${titulos[est.vista]}<span class="sub">${esc(Datos.usuario.nombre)}${modoDemo ? " · demostración" : ""}</span>`;
  app.querySelectorAll(".nav button").forEach((b) => b.classList.toggle("activo", b.dataset.v === est.vista));
  const pend = est.tareas.filter((t) => !t.hecha && (t.responsable === "ambos" || soyYo(t.responsable))).length;
  const c = app.querySelector('[data-c="tareas"]'); c.hidden = !pend; c.textContent = pend;
  const cont = $("#contenido");
  ({ hoy: vistaHoy, calendario: vistaCalendario, tareas: vistaTareas, notas: vistaNotas })[est.vista](cont);
}

// ------------------------------------------------------------------ tarjetas
function tarjetaCita(c) {
  const pasada = (c.fin || c.inicio) < Date.now();
  return `<div class="tarjeta cita ${pasada ? "pasada" : ""}" data-cita="${c.id}">
    <div class="hora">${hora(c.inicio)}<small>${c.fin ? hora(c.fin) : ""}</small></div>
    <div><h3>${esc(c.titulo)}</h3>
      <div class="meta">${c.lugar ? `<span>📍 ${esc(c.lugar)}</span>` : ""}${c.cliente ? `<span>👤 ${esc(c.cliente)}</span>` : ""}</div>
      <div class="meta" style="margin-top:6px">${chipPara(c.para)}${c.recordatorio ? `<span>🔔 ${RECORDATORIOS.find((r) => r[0] == c.recordatorio)?.[1] || ""}</span>` : ""}${c._pendiente ? `<span class="pendiente-sync">● por subir</span>` : ""}</div>
    </div></div>`;
}
function tarjetaTarea(t) {
  const hoy = fechaISO(new Date());
  const vencida = !t.hecha && t.vence && t.vence < hoy;
  return `<div class="tarjeta tarea ${t.hecha ? "hecha" : ""}">
    <button class="check" data-check="${t.id}" aria-label="Marcar hecha">${t.hecha ? "✓" : ""}</button>
    <div data-tarea="${t.id}"><h3>${esc(t.titulo)}</h3>
      <div class="meta">${chipPara(t.responsable)}${t.vence ? `<span class="${vencida ? "chip vencida" : ""}">📅 ${vencida ? "Vencida · " : ""}${esc(fechaLarga(t.vence))}</span>` : ""}${t.prioridad === "alta" ? `<span class="chip alta">Alta</span>` : ""}</div>
      ${t.detalle ? `<div class="meta" style="margin-top:4px">${esc(t.detalle)}</div>` : ""}
    </div></div>`;
}
function tarjetaNota(n) {
  return `<div class="tarjeta nota c-${n.color || "blanco"}" data-nota="${n.id}">
    ${n.titulo ? `<h3>${n.fijada ? "📌 " : ""}${esc(n.titulo)}</h3>` : ""}<p>${esc(n.texto)}</p>
    <div class="pie"><span>${n.etiqueta ? `#${esc(n.etiqueta)}` : ""}</span><span>${esc(nombre(n.actualizadoPor))} · ${haceCuanto(n.actualizado)}</span></div></div>`;
}
function enlazar(cont) {
  cont.querySelectorAll("[data-cita]").forEach((e) => e.onclick = () => editarCita(est.citas.find((c) => c.id === e.dataset.cita)));
  cont.querySelectorAll("[data-tarea]").forEach((e) => e.onclick = () => editarTarea(est.tareas.find((c) => c.id === e.dataset.tarea)));
  cont.querySelectorAll("[data-nota]").forEach((e) => e.onclick = () => editarNota(est.notas.find((c) => c.id === e.dataset.nota)));
  cont.querySelectorAll("[data-check]").forEach((e) => e.onclick = (ev) => {
    ev.stopPropagation();
    const t = est.tareas.find((x) => x.id === e.dataset.check);
    Datos.guardar("tareas", { ...t, hecha: !t.hecha });
    if (!t.hecha) aviso("Tarea completada ✓");
  });
}

// ------------------------------------------------------------------ vistas
function vistaHoy(cont) {
  const hoy = fechaISO(new Date());
  const man = new Date(); man.setDate(man.getDate() + 1);
  const citasHoy = est.citas.filter((c) => diaDe(c.inicio) === hoy).sort((a, b) => a.inicio - b.inicio);
  const citasMan = est.citas.filter((c) => diaDe(c.inicio) === fechaISO(man)).sort((a, b) => a.inicio - b.inicio);
  const lim = new Date(); lim.setDate(lim.getDate() + 2);
  const tareas = est.tareas.filter((t) => !t.hecha && (!t.vence || t.vence <= fechaISO(lim))).sort((a, b) => (a.vence || "9").localeCompare(b.vence || "9"));
  const fijadas = est.notas.filter((n) => n.fijada).sort((a, b) => b.actualizado - a.actualizado);
  const h = new Date().getHours();
  cont.innerHTML = `
    <div class="saludo">${h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches"}, ${esc(Datos.usuario.nombre)}</div>
    <p>${esc(fechaLarga(hoy).replace("Hoy, ", ""))} · ${citasHoy.length} ${citasHoy.length === 1 ? "cita" : "citas"} hoy</p>
    <h2 class="titulo">Citas de hoy</h2>
    ${citasHoy.map(tarjetaCita).join("") || `<div class="tarjeta vacio">No hay citas para hoy.</div>`}
    <h2 class="titulo">Pendientes <small>vencen pronto</small></h2>
    ${tareas.map(tarjetaTarea).join("") || `<div class="tarjeta vacio">Nada pendiente para estos días. 🎉</div>`}
    ${citasMan.length ? `<h2 class="titulo">Mañana</h2>${citasMan.map(tarjetaCita).join("")}` : ""}
    ${fijadas.length ? `<h2 class="titulo">Notas fijadas</h2><div class="notas">${fijadas.map(tarjetaNota).join("")}</div>` : ""}`;
  enlazar(cont);
}

function vistaCalendario(cont) {
  const m = est.mes, a = m.getFullYear(), mm = m.getMonth();
  const primero = new Date(a, mm, 1);
  const desfase = (primero.getDay() + 6) % 7; // semana empieza el lunes
  const inicio = new Date(a, mm, 1 - desfase);
  const hoy = fechaISO(new Date());
  const porDia = {};
  est.citas.forEach((c) => { (porDia[diaDe(c.inicio)] ||= []).push(c); });
  const tareasDia = {};
  est.tareas.filter((t) => !t.hecha && t.vence).forEach((t) => { (tareasDia[t.vence] ||= []).push(t); });
  let celdas = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(inicio); d.setDate(inicio.getDate() + i);
    const iso = fechaISO(d);
    const n = (porDia[iso] || []).length, nt = (tareasDia[iso] || []).length;
    celdas += `<button class="dia ${d.getMonth() !== mm ? "otro" : ""} ${iso === hoy ? "hoy" : ""} ${iso === est.diaSel ? "sel" : ""}" data-dia="${iso}">
      ${d.getDate()}<span class="puntos">${"<i></i>".repeat(Math.min(n, 3))}${nt ? `<i class="t"></i>` : ""}</span></button>`;
  }
  const citasSel = (porDia[est.diaSel] || []).sort((x, y) => x.inicio - y.inicio);
  const tareasSel = tareasDia[est.diaSel] || [];
  cont.innerHTML = `
    <div class="mes-cab"><button id="m-ant" aria-label="Mes anterior">‹</button>
      <h2>${MESES[mm]} ${a}</h2>
      <div style="display:flex;gap:6px"><button class="hoy-btn" id="m-hoy">Hoy</button><button id="m-sig" aria-label="Mes siguiente">›</button></div></div>
    <div class="mes">${["L", "M", "M", "J", "V", "S", "D"].map((x) => `<div class="dsem">${x}</div>`).join("")}${celdas}</div>
    <h2 class="titulo">${esc(fechaLarga(est.diaSel))}</h2>
    ${citasSel.map(tarjetaCita).join("") || `<div class="tarjeta vacio">Sin citas este día. Toque + para agregar una.</div>`}
    ${tareasSel.length ? `<h2 class="titulo">Tareas que vencen</h2>${tareasSel.map(tarjetaTarea).join("")}` : ""}`;
  cont.querySelectorAll("[data-dia]").forEach((b) => b.onclick = () => {
    est.diaSel = b.dataset.dia; const d = deISO(est.diaSel);
    if (d.getMonth() !== mm) est.mes = new Date(d.getFullYear(), d.getMonth(), 1);
    pintar();
  });
  $("#m-ant").onclick = () => { est.mes = new Date(a, mm - 1, 1); pintar(); };
  $("#m-sig").onclick = () => { est.mes = new Date(a, mm + 1, 1); pintar(); };
  $("#m-hoy").onclick = () => { est.mes = new Date(); est.diaSel = hoy; pintar(); };
  // deslizar para cambiar de mes
  let x0 = null; const mes = cont.querySelector(".mes");
  mes.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  mes.addEventListener("touchend", (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 60) { est.mes = new Date(a, mm + (dx < 0 ? 1 : -1), 1); pintar(); } x0 = null; });
  enlazar(cont);
}

function vistaTareas(cont) {
  const f = est.filtroTareas, q = est.buscarTareas.toLowerCase();
  let lista = est.tareas.filter((t) => {
    if (f === "pendientes" && t.hecha) return false;
    if (f === "mias" && (t.hecha || !(soyYo(t.responsable) || t.responsable === "ambos"))) return false;
    if (f === "otro" && (t.hecha || soyYo(t.responsable) || t.responsable === "ambos")) return false;
    if (f === "hechas" && !t.hecha) return false;
    return !q || (t.titulo + " " + (t.detalle || "")).toLowerCase().includes(q);
  });
  const prio = { alta: 0, media: 1, baja: 2 };
  lista.sort((a, b) => f === "hechas" ? b.actualizado - a.actualizado : (a.vence || "9").localeCompare(b.vence || "9") || (prio[a.prioridad] ?? 1) - (prio[b.prioridad] ?? 1));
  const otro = Datos.miembros.find((m) => !soyYo(m.correo));
  cont.innerHTML = `
    <input class="buscar" id="q-t" type="search" placeholder="Buscar tareas…" value="${esc(est.buscarTareas)}">
    <div class="filtros">${[["pendientes", "Pendientes"], ["mias", "Mías"], ["otro", otro ? `De ${otro.nombre}` : "Del otro"], ["hechas", "Hechas"]]
      .map(([k, t]) => `<button data-f="${k}" class="${f === k ? "activo" : ""}">${esc(t)}</button>`).join("")}</div>
    ${lista.map(tarjetaTarea).join("") || `<div class="tarjeta vacio">${f === "hechas" ? "Todavía no hay tareas hechas." : "No hay tareas aquí. Toque + para crear una."}</div>`}`;
  cont.querySelectorAll("[data-f]").forEach((b) => b.onclick = () => { est.filtroTareas = b.dataset.f; pintar(); });
  const qi = $("#q-t"); qi.oninput = () => { est.buscarTareas = qi.value; const pos = qi.selectionStart; pintar(); const n = $("#q-t"); n.focus(); n.setSelectionRange(pos, pos); };
  enlazar(cont);
}

function vistaNotas(cont) {
  const q = est.buscarNotas.toLowerCase();
  const lista = est.notas.filter((n) => !q || (n.titulo + " " + n.texto + " " + (n.etiqueta || "")).toLowerCase().includes(q))
    .sort((a, b) => (b.fijada ? 1 : 0) - (a.fijada ? 1 : 0) || b.actualizado - a.actualizado);
  cont.innerHTML = `
    <input class="buscar" id="q-n" type="search" placeholder="Buscar en las notas…" value="${esc(est.buscarNotas)}">
    ${lista.length ? `<div class="notas">${lista.map(tarjetaNota).join("")}</div>` : `<div class="tarjeta vacio">No hay notas${q ? " con esa búsqueda" : ". Toque + para escribir la primera"}.</div>`}`;
  const qi = $("#q-n"); qi.oninput = () => { est.buscarNotas = qi.value; const pos = qi.selectionStart; pintar(); const n = $("#q-n"); n.focus(); n.setSelectionRange(pos, pos); };
  enlazar(cont);
}

// confirmación dentro de la app (los navegadores instalados y la vista previa bloquean confirm())
function preguntar(texto, si = "Eliminar") {
  return new Promise((res) => {
    const d = document.createElement("div");
    d.className = "confirmar";
    d.innerHTML = `<div><p>${esc(texto)}</p><div class="acciones"><button class="btn peligro" data-r="1">${esc(si)}</button><button class="btn sec" data-r="0">Cancelar</button></div></div>`;
    document.body.appendChild(d);
    d.onclick = (e) => { const b = e.target.closest("[data-r]"); if (b || e.target === d) { d.remove(); res(b?.dataset.r === "1"); } };
  });
}

// ------------------------------------------------------------------ hojas (formularios)
function abrirHoja(html, alCerrar) {
  hoja.innerHTML = `<div role="dialog" aria-modal="true"><div class="agarre"></div>${html}</div>`;
  hoja.hidden = false;
  hoja.onclick = (e) => { if (e.target === hoja) cerrarHoja(); };
  hoja._alCerrar = alCerrar;
  document.addEventListener("keydown", escCerrar);
  return hoja.firstElementChild;
}
function cerrarHoja() {
  hoja._alCerrar?.(); hoja._alCerrar = null;
  hoja.hidden = true; hoja.innerHTML = ""; est.notaAbierta = null;
  document.removeEventListener("keydown", escCerrar);
}
function escCerrar(e) { if (e.key === "Escape") cerrarHoja(); }
const opcionesPara = (sel) => [["ambos", "Ambos"], ...Datos.miembros.map((m) => [m.correo, soyYo(m.correo) ? `${m.nombre} (yo)` : m.nombre])]
  .map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? "selected" : ""}>${esc(t)}</option>`).join("");

function menuAgregar() {
  const h = abrirHoja(`<h2>Agregar</h2><div class="menu-lista">
    <button data-a="cita">📅 Cita en la agenda</button><button data-a="tarea">✓ Tarea o pendiente</button><button data-a="nota">✎ Nota en común</button></div>`);
  h.querySelectorAll("[data-a]").forEach((b) => b.onclick = () => {
    cerrarHoja(); ({ cita: () => editarCita(null, fechaISO(new Date())), tarea: () => editarTarea(null), nota: () => editarNota(null) })[b.dataset.a]();
  });
}

function editarCita(c, dia) {
  const nuevo = !c;
  const ahora = new Date(); ahora.setMinutes(0, 0, 0); ahora.setHours(Math.min(ahora.getHours() + 1, 18));
  const ini = c ? new Date(c.inicio) : (() => { const d = deISO(dia || fechaISO(new Date())); d.setHours(ahora.getHours(), 0, 0, 0); return d; })();
  const fin = c?.fin ? new Date(c.fin) : new Date(ini.getTime() + 3600e3);
  const h = abrirHoja(`<h2>${nuevo ? "Nueva cita" : "Cita"}</h2>
  <form id="f-cita">
    <label class="campo"><span>Título</span><input name="titulo" required value="${esc(c?.titulo)}" placeholder="Ej.: Levantamiento parcela 312-A"></label>
    <div class="fila">
      <label class="campo"><span>Fecha</span><input name="fecha" type="date" required value="${fechaISO(ini)}"></label>
    </div>
    <div class="fila">
      <label class="campo"><span>Desde</span><input name="desde" type="time" required value="${hora(ini.getTime())}"></label>
      <label class="campo"><span>Hasta</span><input name="hasta" type="time" value="${hora(fin.getTime())}"></label>
    </div>
    <label class="campo"><span>Lugar</span><input name="lugar" value="${esc(c?.lugar)}" placeholder="Dirección u oficina"></label>
    <label class="campo"><span>Cliente o expediente</span><input name="cliente" value="${esc(c?.cliente)}"></label>
    <div class="fila">
      <label class="campo"><span>Para</span><select name="para">${opcionesPara(c?.para || "ambos")}</select></label>
      <label class="campo"><span>Recordatorio</span><select name="recordatorio">${RECORDATORIOS.map(([v, t]) => `<option value="${v}" ${v == (c?.recordatorio ?? 30) ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    </div>
    <label class="campo"><span>Detalles</span><textarea name="detalle" rows="3">${esc(c?.detalle)}</textarea></label>
    ${c ? `<p class="guardado">Creada por ${esc(nombre(c.creadoPor))} · modificada por ${esc(nombre(c.actualizadoPor))} ${haceCuanto(c.actualizado)}</p>` : ""}
    <div class="acciones"><button class="btn">${nuevo ? "Agregar cita" : "Guardar"}</button><button type="button" class="btn sec" id="cancelar">Cerrar</button></div>
    ${c ? `<div class="acciones"><button type="button" class="btn sec" id="ics">📲 Agregar a mi calendario</button><button type="button" class="btn peligro" id="borrar">Eliminar</button></div>` : ""}
  </form>`);
  h.querySelector("#cancelar").onclick = cerrarHoja;
  h.querySelector("#f-cita").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const [a, m, d] = f.fecha.value.split("-").map(Number);
    const t = (v) => { const [hh, mi] = v.split(":").map(Number); return new Date(a, m - 1, d, hh, mi).getTime(); };
    const inicio = t(f.desde.value);
    let finMs = f.hasta.value ? t(f.hasta.value) : inicio + 3600e3;
    if (finMs <= inicio) finMs = inicio + 3600e3;
    const cambioHora = !c || c.inicio !== inicio || c.recordatorio != f.recordatorio.value;
    Datos.guardar("citas", { ...(c || {}), titulo: f.titulo.value.trim(), inicio, fin: finMs, lugar: f.lugar.value.trim(), cliente: f.cliente.value.trim(),
      para: f.para.value, recordatorio: Number(f.recordatorio.value), detalle: f.detalle.value.trim(), ...(cambioHora ? { avisado: false } : {}) });
    est.diaSel = f.fecha.value; est.mes = new Date(a, m - 1, 1);
    cerrarHoja(); aviso(nuevo ? "Cita agregada" : "Cita guardada");
  };
  if (c) {
    h.querySelector("#borrar").onclick = async () => { if (await preguntar("¿Eliminar esta cita para los dos?")) { await Datos.borrar("citas", c.id); cerrarHoja(); aviso("Cita eliminada"); } };
    h.querySelector("#ics").onclick = () => descargarICS(c);
  }
}

function editarTarea(t) {
  const nuevo = !t;
  const otro = Datos.miembros.find((m) => !soyYo(m.correo));
  const h = abrirHoja(`<h2>${nuevo ? "Nueva tarea" : "Tarea"}</h2>
  <form id="f-tarea">
    <label class="campo"><span>¿Qué hay que hacer?</span><input name="titulo" required value="${esc(t?.titulo)}" placeholder="Ej.: Enviar cotización al cliente"></label>
    <div class="fila">
      <label class="campo"><span>Responsable</span><select name="responsable">${opcionesPara(t?.responsable || otro?.correo || "ambos")}</select></label>
      <label class="campo"><span>Fecha límite</span><input name="vence" type="date" value="${esc(t?.vence || "")}"></label>
    </div>
    <label class="campo"><span>Prioridad</span><select name="prioridad">${[["alta", "Alta"], ["media", "Media"], ["baja", "Baja"]].map(([v, x]) => `<option value="${v}" ${v === (t?.prioridad || "media") ? "selected" : ""}>${x}</option>`).join("")}</select></label>
    <label class="campo"><span>Detalles</span><textarea name="detalle" rows="3">${esc(t?.detalle)}</textarea></label>
    ${t ? `<p class="guardado">Creada por ${esc(nombre(t.creadoPor))} · modificada por ${esc(nombre(t.actualizadoPor))} ${haceCuanto(t.actualizado)}</p>` : ""}
    <div class="acciones"><button class="btn">${nuevo ? "Crear tarea" : "Guardar"}</button><button type="button" class="btn sec" id="cancelar">Cerrar</button></div>
    ${t ? `<div class="acciones"><button type="button" class="btn sec" id="hecha">${t.hecha ? "Marcar pendiente" : "✓ Marcar hecha"}</button><button type="button" class="btn peligro" id="borrar">Eliminar</button></div>` : ""}
  </form>`);
  h.querySelector("#cancelar").onclick = cerrarHoja;
  h.querySelector("#f-tarea").onsubmit = (e) => {
    e.preventDefault(); const f = e.target;
    const cambio = !t || t.vence !== f.vence.value;
    Datos.guardar("tareas", { ...(t || { hecha: false }), titulo: f.titulo.value.trim(), responsable: f.responsable.value, vence: f.vence.value,
      prioridad: f.prioridad.value, detalle: f.detalle.value.trim(), ...(cambio ? { avisado: false } : {}) });
    cerrarHoja(); aviso(nuevo ? "Tarea creada" : "Tarea guardada");
  };
  if (t) {
    h.querySelector("#hecha").onclick = () => { Datos.guardar("tareas", { ...t, hecha: !t.hecha }); cerrarHoja(); };
    h.querySelector("#borrar").onclick = async () => { if (await preguntar("¿Eliminar esta tarea para los dos?")) { await Datos.borrar("tareas", t.id); cerrarHoja(); aviso("Tarea eliminada"); } };
  }
}

function editarNota(n) {
  let id = n?.id || null;
  let base = n ? { ...n } : { titulo: "", texto: "", color: "amarillo", fijada: false, etiqueta: "" };
  let tempo = null, sucio = false;
  const h = abrirHoja(`
  <div class="editor-nota">
    <div id="otro-edita"></div>
    <label class="campo"><input name="titulo" id="n-titulo" placeholder="Título" value="${esc(base.titulo)}" style="font-weight:700;font-size:18px"></label>
    <label class="campo"><textarea id="n-texto" placeholder="Escriba aquí… los dos ven los cambios al instante.">${esc(base.texto)}</textarea></label>
    <div class="fila" style="align-items:center">
      <div class="colores" id="n-colores">${COLORES.map((c) => `<button type="button" class="c-${c} ${c === base.color ? "sel" : ""}" data-color="${c}" aria-label="${c}"></button>`).join("")}</div>
      <label class="campo" style="margin:0"><input id="n-etiqueta" placeholder="#etiqueta" value="${esc(base.etiqueta)}"></label>
    </div>
    <p class="guardado" id="n-estado">${n ? `Modificada por ${esc(nombre(n.actualizadoPor))} ${haceCuanto(n.actualizado)}` : "Se guarda sola mientras escribe."}</p>
    <div class="acciones"><button type="button" class="btn" id="listo">Listo</button><button type="button" class="btn sec" id="fijar">${base.fijada ? "Desfijar" : "📌 Fijar"}</button>
    ${n ? `<button type="button" class="btn peligro" id="borrar">Eliminar</button>` : ""}</div>
  </div>`, () => { if (sucio) guardarYa(); });
  est.notaAbierta = { id, alCambiar: (remota) => {
    // cambió en el otro equipo mientras está abierta
    const enfocado = h.contains(document.activeElement) && ["n-titulo", "n-texto"].includes(document.activeElement.id);
    if (remota.actualizadoPor === Datos.usuario.correo) return;
    if (!enfocado && !sucio) {
      base = { ...remota }; $("#n-titulo").value = remota.titulo || ""; $("#n-texto").value = remota.texto || "";
      $("#n-estado").textContent = `Actualizada por ${nombre(remota.actualizadoPor)} ${haceCuanto(remota.actualizado)}`;
    } else {
      $("#otro-edita").innerHTML = `<div class="editando-otro">${esc(nombre(remota.actualizadoPor))} también cambió esta nota. <button class="enlace" id="ver-otra">Ver su versión</button></div>`;
      $("#ver-otra").onclick = () => { base = { ...remota }; $("#n-titulo").value = remota.titulo || ""; $("#n-texto").value = remota.texto || ""; sucio = false; $("#otro-edita").innerHTML = ""; };
    }
  } };
  const guardarYa = async () => {
    clearTimeout(tempo); sucio = false;
    const datos = { ...base, id, titulo: $("#n-titulo")?.value.trim() ?? base.titulo, texto: $("#n-texto")?.value ?? base.texto,
      etiqueta: ($("#n-etiqueta")?.value ?? base.etiqueta).replace(/^#/, "").trim() };
    if (!id && !datos.titulo && !datos.texto.trim()) return;
    id = await Datos.guardar("notas", datos);
    base = { ...datos, id };
    if (est.notaAbierta) est.notaAbierta.id = id;
    const e = $("#n-estado"); if (e) e.textContent = "Guardado ✓";
  };
  const programar = () => { sucio = true; const e = $("#n-estado"); if (e) e.textContent = "Escribiendo…"; clearTimeout(tempo); tempo = setTimeout(guardarYa, 700); };
  ["n-titulo", "n-texto", "n-etiqueta"].forEach((i) => $("#" + i).addEventListener("input", programar));
  h.querySelectorAll("[data-color]").forEach((b) => b.onclick = () => {
    base.color = b.dataset.color; h.querySelectorAll("[data-color]").forEach((x) => x.classList.toggle("sel", x === b)); guardarYa();
  });
  $("#fijar").onclick = () => { base.fijada = !base.fijada; $("#fijar").textContent = base.fijada ? "Desfijar" : "📌 Fijar"; guardarYa(); };
  $("#listo").onclick = cerrarHoja;
  if (n) $("#borrar").onclick = async () => { if (await preguntar("¿Eliminar esta nota para los dos?")) { sucio = false; await Datos.borrar("notas", id); cerrarHoja(); aviso("Nota eliminada"); } };
  if (!n) setTimeout(() => $("#n-titulo")?.focus(), 250);
}

// ------------------------------------------------------------------ menú
function menu() {
  const h = abrirHoja(`<h2>${esc(Datos.usuario.nombre)}</h2><p class="guardado" style="margin-top:-8px">${esc(Datos.usuario.correo)}</p>
  <div class="menu-lista">
    <button id="m-avisos">🔔 Activar avisos en este equipo</button>
    <button id="m-instalar">📲 Instalar la app en este equipo</button>
    <button id="m-salir">↩ Salir</button>
  </div>
  <p class="guardado" style="margin-top:14px">${modoDemo ? "Modo demostración: los datos están solo en este navegador." : "Sincronizado en línea. Sin señal, los cambios se guardan y suben al volver la conexión."}</p>`);
  h.querySelector("#m-salir").onclick = async () => { cerrarHoja(); await Datos.salir(); detener(); pantallaEntrada(); };
  h.querySelector("#m-avisos").onclick = async () => { cerrarHoja(); await activarAvisos(true); };
  h.querySelector("#m-instalar").onclick = () => { cerrarHoja(); instalar(); };
}

// ------------------------------------------------------------------ calendario del teléfono (.ics)
function descargarICS(c) {
  const f = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const t = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/[,;]/g, (x) => "\\" + x).replace(/\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Geo Datum Center//Agenda//ES", "BEGIN:VEVENT",
    `UID:${c.id}@agenda-gdc`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(c.inicio)}`, `DTEND:${f(c.fin || c.inicio + 3600e3)}`,
    `SUMMARY:${t(c.titulo)}`, c.lugar ? `LOCATION:${t(c.lugar)}` : "", `DESCRIPTION:${t([c.cliente, c.detalle].filter(Boolean).join("\n"))}`,
    ...(c.recordatorio ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${t(c.titulo)}`, `TRIGGER:-PT${c.recordatorio}M`, "END:VALARM"] : []),
    "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = (c.titulo || "cita").replace(/[^\w áéíóúñ-]/gi, "").slice(0, 40) + ".ics";
  a.click();
}

// ------------------------------------------------------------------ instalación y avisos
let pedidoInstalar = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedidoInstalar = e; });
function instalar() {
  if (pedidoInstalar) { pedidoInstalar.prompt(); pedidoInstalar = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  abrirHoja(`<h2>Instalar la app</h2>${ios
    ? `<p>En el iPhone, ábrala en <b>Safari</b>, toque <b>Compartir</b> (el cuadro con la flecha ↑) y luego <b>«Agregar a inicio»</b>.</p><p class="guardado">Para recibir avisos en el iPhone hay que instalarla así (iOS 16.4 o más reciente).</p>`
    : `<p>En Android o en la PC, abra el menú del navegador (⋮) y toque <b>«Instalar app»</b> o <b>«Agregar a la pantalla principal»</b>.</p>`}
    <div class="acciones"><button class="btn" onclick="document.getElementById('hoja').click()">Entendido</button></div>`);
  hoja.querySelector(".btn").onclick = cerrarHoja;
}

let swReg = null;
async function registrarSW() {
  if (!("serviceWorker" in navigator)) return null;
  try { swReg = await navigator.serviceWorker.register("sw.js"); } catch (e) { console.warn("sw", e); }
  return swReg;
}

async function activarAvisos(preguntar) {
  if (!("Notification" in window)) { if (preguntar) aviso("Este navegador no permite avisos. En iPhone, instale primero la app en la pantalla de inicio."); return; }
  if (Notification.permission === "default" && preguntar) await Notification.requestPermission();
  if (Notification.permission !== "granted") { if (preguntar) aviso("Los avisos están bloqueados en este equipo. Actívelos en los ajustes del navegador."); return; }
  if (!modoDemo && CONFIG.vapidKey && swReg) {
    try {
      const msg = await import(`https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js`);
      const m = msg.getMessaging(Datos.fb.app);
      const token = await msg.getToken(m, { vapidKey: CONFIG.vapidKey, serviceWorkerRegistration: swReg });
      await Datos.registrarAvisos(token);
      msg.onMessage(m, (p) => aviso(`🔔 ${p.notification?.title || ""} ${p.notification?.body || ""}`, "oro"));
    } catch (e) { console.warn("avisos", e); if (preguntar) aviso("No se pudieron activar los avisos en línea; quedan los avisos con la app abierta."); return; }
  }
  if (preguntar) {
    aviso("Avisos activados en este equipo ✓");
    mostrarNotificacion("Avisos activados", "Le avisaremos antes de cada cita y de las tareas que vencen.");
  }
}

function mostrarNotificacion(titulo, cuerpo, etiqueta) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const op = { body: cuerpo, icon: "iconos/icono-192.png", badge: "iconos/icono-96.png", tag: etiqueta || titulo };
  if (swReg?.showNotification) swReg.showNotification(titulo, op); else new Notification(titulo, op);
}

// recordatorios mientras la app está abierta (con la app cerrada los envía el servidor)
function revisarRecordatorios() {
  let vistos = {};
  try { vistos = JSON.parse(localStorage.getItem("agenda-avisados") || "{}"); } catch { /* */ }
  const ahora = Date.now();
  for (const c of est.citas) {
    if (!c.recordatorio || !(c.para === "ambos" || soyYo(c.para))) continue;
    const cuando = c.inicio - c.recordatorio * 60e3, clave = c.id + ":" + c.inicio;
    if (ahora >= cuando && ahora < c.inicio && !vistos[clave]) {
      vistos[clave] = 1;
      const dia = diaDe(c.inicio) === fechaISO(new Date()) ? "" : diaDe(c.inicio) === fechaISO(new Date(Date.now() + 864e5)) ? "mañana " : fechaLarga(diaDe(c.inicio)) + ", ";
      const txt = `${dia}${hora12(c.inicio)}${c.lugar ? " · " + c.lugar : ""}`;
      mostrarNotificacion(`📅 ${c.titulo}`, txt, clave); aviso(`🔔 ${c.titulo} — ${txt}`, "oro");
    }
  }
  try { localStorage.setItem("agenda-avisados", JSON.stringify(vistos)); } catch { /* */ }
}

// ------------------------------------------------------------------ sincronización
let oyentes = [], reloj = null;
function detener() { oyentes.forEach((f) => f && f()); oyentes = []; clearInterval(reloj); }

function avisarCambiosAjenos(col, anterior, nueva) {
  if (est.primera[col]) { est.primera[col] = false; return; }
  const yo = Datos.usuario.correo;
  const ant = new Map(anterior.map((x) => [x.id, x]));
  for (const x of nueva) {
    if (x.actualizadoPor === yo || x._pendiente) continue;
    const a = ant.get(x.id);
    if (a && a.actualizado === x.actualizado) continue;
    const quien = nombre(x.actualizadoPor);
    const que = { citas: "la cita", tareas: "la tarea", notas: "la nota" }[col];
    const txt = !a ? `${quien} agregó ${que}: ${x.titulo || "(sin título)"}` :
      (col === "tareas" && x.hecha && !a.hecha) ? `${quien} completó: ${x.titulo}` : `${quien} cambió ${que}: ${x.titulo || "(sin título)"}`;
    aviso(txt);
    if (document.hidden) mostrarNotificacion("Agenda GDC", txt, col + x.id);
  }
}

function arrancar() {
  detener(); marco(); pintar();
  for (const col of ["citas", "tareas", "notas"]) {
    est.primera[col] = true;
    oyentes.push(Datos.escuchar(col, (lista) => {
      avisarCambiosAjenos(col, est[col], lista);
      est[col] = lista;
      if (col === "notas" && est.notaAbierta?.id) {
        const n = lista.find((x) => x.id === est.notaAbierta.id);
        if (n) est.notaAbierta.alCambiar(n);
      }
      pintar();
    }));
  }
  reloj = setInterval(() => { revisarRecordatorios(); if (est.vista === "hoy" && hoja.hidden) pintar(); }, 30000);
  setTimeout(revisarRecordatorios, 1500);
  registrarSW().then(() => { if ("Notification" in window && Notification.permission === "granted") activarAvisos(false); });
}

// ------------------------------------------------------------------ inicio
(async () => {
  try {
    if (await Datos.iniciar()) arrancar(); else pantallaEntrada();
  } catch (e) {
    console.error(e); pantallaEntrada(e.message || "No se pudo iniciar la agenda.");
  }
})();
