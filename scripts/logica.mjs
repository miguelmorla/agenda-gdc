// Qué avisos hay que mandar ahora (sin Firebase: se prueba sola).
export const VENTANA_MIN = 6;   // se adelanta hasta 6 min, porque la tarea programada corre cada ~10 min

export function citasPorAvisar(citas, ahora) {
  return citas.filter((c) => {
    if (!c.recordatorio || c.avisado) return false;
    const cuando = c.inicio - c.recordatorio * 60e3;
    return ahora >= cuando - VENTANA_MIN * 60e3 && ahora < c.inicio;
  });
}

export function destinatarios(para, miembros) {
  return para === "ambos" || !para ? miembros.map((m) => m.correo) : [para.toLowerCase()];
}

const p2 = (n) => String(n).padStart(2, "0");
export function horaLocal(ms, zona = "America/Santo_Domingo") {
  return new Intl.DateTimeFormat("es-DO", { timeZone: zona, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(ms));
}
export function fechaLocal(ms, zona = "America/Santo_Domingo") {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
  return f; // AAAA-MM-DD
}
export function horaDelDia(ms, zona = "America/Santo_Domingo") {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: zona, hour: "numeric", hour12: false }).format(new Date(ms))) % 24;
}

export function mensajeCita(c, ahora) {
  const faltan = Math.max(0, Math.round((c.inicio - ahora) / 60e3));
  const cuando = faltan >= 120 ? `a las ${horaLocal(c.inicio)}` : faltan <= 1 ? "ahora" : `en ${faltan} min (${horaLocal(c.inicio)})`;
  return { titulo: `📅 ${c.titulo}`, cuerpo: [cuando, c.lugar, c.cliente].filter(Boolean).join(" · "), etiqueta: "cita-" + c.id };
}

// resumen de la mañana: tareas de cada miembro que vencen hoy o están vencidas
export function resumenTareas(tareas, correo, hoy) {
  const mias = tareas.filter((t) => !t.hecha && t.vence && t.vence <= hoy && (t.responsable === "ambos" || t.responsable === correo));
  if (!mias.length) return null;
  const vencidas = mias.filter((t) => t.vence < hoy).length;
  const cuerpo = mias.slice(0, 4).map((t) => "• " + t.titulo).join("\n") + (mias.length > 4 ? `\n… y ${mias.length - 4} más` : "");
  return { titulo: `✓ ${mias.length} ${mias.length === 1 ? "tarea" : "tareas"} para hoy${vencidas ? ` (${vencidas} vencida${vencidas > 1 ? "s" : ""})` : ""}`,
    cuerpo, etiqueta: "resumen-" + hoy };
}
