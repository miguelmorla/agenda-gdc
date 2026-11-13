// Envía los avisos de la agenda. Lo ejecuta GitHub Actions cada ~10 minutos.
// Necesita el secreto FIREBASE_SERVICE_ACCOUNT (JSON de la cuenta de servicio de Firebase).
import admin from "firebase-admin";
import { citasPorAvisar, destinatarios, mensajeCita, resumenTareas, fechaLocal, horaDelDia } from "./logica.mjs";

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
const ahora = Date.now();

const miembros = (await db.collection("miembros").get()).docs.map((d) => ({ correo: d.id.toLowerCase(), ...d.data() }));
const tokensSnap = await db.collection("tokens").get();
const tokensDe = (correos) => tokensSnap.docs.filter((d) => correos.includes(d.data().correo)).map((d) => d.id);

async function enviar(correos, msg) {
  const tokens = tokensDe(correos);
  if (!tokens.length) return 0;
  const r = await admin.messaging().sendEachForMulticast({
    tokens, data: { titulo: msg.titulo, cuerpo: msg.cuerpo, etiqueta: msg.etiqueta, url: "./" },
    webpush: { headers: { Urgency: "high", TTL: "3600" } },
  });
  // tokens viejos (app desinstalada, permiso quitado): se borran
  await Promise.all(r.responses.map((x, i) => {
    const c = x.error?.code || "";
    return c.includes("registration-token-not-registered") || c.includes("invalid-argument") ? db.doc("tokens/" + tokens[i]).delete() : null;
  }));
  return r.successCount;
}

// 1) citas
const desde = ahora - 60e3, hasta = ahora + 25 * 3600e3;
const citas = (await db.collection("citas").where("inicio", ">", desde).where("inicio", "<", hasta).get())
  .docs.map((d) => ({ id: d.id, ...d.data() }));
let enviados = 0;
for (const c of citasPorAvisar(citas, ahora)) {
  enviados += await enviar(destinatarios(c.para, miembros), mensajeCita(c, ahora));
  await db.doc("citas/" + c.id).update({ avisado: true });
}

// 2) resumen de tareas, una vez al día entre las 7 y las 9 de la mañana
const hoy = fechaLocal(ahora);
const estado = db.doc("sistema/avisos");
const ultimo = (await estado.get()).data()?.resumen;
if (horaDelDia(ahora) >= 7 && horaDelDia(ahora) < 9 && ultimo !== hoy) {
  const tareas = (await db.collection("tareas").where("hecha", "==", false).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  for (const m of miembros) {
    const msg = resumenTareas(tareas, m.correo, hoy);
    if (msg) enviados += await enviar([m.correo], msg);
  }
  await estado.set({ resumen: hoy }, { merge: true });
}
console.log(`Avisos enviados: ${enviados}`);
