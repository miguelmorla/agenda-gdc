// Capa de datos: la misma interfaz para Firebase (en línea, tiempo real) y para el modo demostración
// (localStorage, sincroniza entre pestañas del mismo navegador).
//
//   await Datos.iniciar()                 -> true si hay sesión
//   Datos.entrar(correo, clave) / salir()
//   Datos.usuario                         -> {correo, nombre}
//   Datos.miembros                        -> [{correo, nombre}]
//   Datos.escuchar(coleccion, cb)         -> cb(lista) cada vez que cambia; devuelve función para dejar de escuchar
//   Datos.guardar(coleccion, obj)         -> crea (sin id) o actualiza (con id); devuelve el id
//   Datos.borrar(coleccion, id)
import { CONFIG } from "./config.js";

const FB_VER = "10.12.2";
const COLECCIONES = ["citas", "tareas", "notas", "ventas", "ajustes"];
export const modoDemo = !CONFIG.firebase || !CONFIG.firebase.projectId;

function marca(obj) {
  return { ...obj, actualizadoPor: Datos.usuario?.correo || "", actualizado: Date.now() };
}

// ------------------------------------------------------------------ demostración
const demo = {
  canal: typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("agenda-demo") : null,
  oyentes: {},
  leer(col) {
    try { return JSON.parse(localStorage.getItem("agenda-demo-" + col) || "[]"); } catch { return []; }
  },
  escribir(col, lista) {
    try { localStorage.setItem("agenda-demo-" + col, JSON.stringify(lista)); } catch { /* sin almacenamiento */ }
    this.avisar(col);
    this.canal?.postMessage(col);
  },
  avisar(col) { (this.oyentes[col] || []).forEach((cb) => cb(this.leer(col))); },
  sembrar() {
    if (localStorage.getItem("agenda-demo-sembrado")) return;
    const hoy = new Date(); hoy.setSeconds(0, 0);
    const en = (d, h, m = 0) => { const x = new Date(hoy); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.getTime(); };
    const dia = (d) => { const x = new Date(hoy); x.setDate(x.getDate() + d); return fechaISO(x); };
    const g = "gerente@geodatum.do", y = "miguel@geodatum.do";
    const base = (o, quien) => ({ id: Math.random().toString(36).slice(2), creadoPor: quien, actualizadoPor: quien, actualizado: Date.now() - 3600e3, ...o });
    localStorage.setItem("agenda-demo-citas", JSON.stringify([
      base({ titulo: "Levantamiento parcela 312-A", inicio: en(0, 9), fin: en(0, 11, 30), lugar: "Jarabacoa", cliente: "Familia Pérez", para: "ambos", recordatorio: 60, detalle: "Llevar el RTK y las varillas." }, y),
      base({ titulo: "Reunión con notario", inicio: en(0, 15), fin: en(0, 16), lugar: "Oficina", cliente: "Lic. Rodríguez", para: g, recordatorio: 30, detalle: "Legalizar la solicitud de autorización." }, g),
      base({ titulo: "Depósito en Mensuras", inicio: en(1, 8, 30), fin: en(1, 10), lugar: "Dirección Regional Central", cliente: "Exp. 6632026000777", para: y, recordatorio: 1440, detalle: "" }, g),
      base({ titulo: "Visita al cliente — deslinde", inicio: en(3, 10), fin: en(3, 12), lugar: "Santo Domingo Norte", cliente: "María Rosario", para: "ambos", recordatorio: 60, detalle: "" }, y),
    ]));
    localStorage.setItem("agenda-demo-tareas", JSON.stringify([
      base({ titulo: "Enviar cotización a la Familia Pérez", responsable: g, vence: dia(0), prioridad: "alta", hecha: false, detalle: "" }, y),
      base({ titulo: "Revisar observaciones de Mensuras", responsable: y, vence: dia(1), prioridad: "alta", hecha: false, detalle: "Exp. 6632026000777" }, g),
      base({ titulo: "Renovar licencia de Civil 3D", responsable: "ambos", vence: dia(6), prioridad: "media", hecha: false, detalle: "" }, y),
      base({ titulo: "Archivar planos de octubre", responsable: g, vence: dia(-1), prioridad: "baja", hecha: true, detalle: "" }, g),
    ]));
    localStorage.setItem("agenda-demo-notas", JSON.stringify([
      base({ titulo: "Clientes por llamar", texto: "• Sr. Tejada — subdivisión en Boca Chica\n• Familia Fermín — cotizar deslinde\n• Ing. Batista — planos de la urbanización", color: "amarillo", fijada: true, etiqueta: "Ventas" }, g),
      base({ titulo: "Acuerdos de la semana", texto: "Lunes: campo en Jarabacoa.\nMiércoles: depósito de expedientes.\nViernes: cierre de cuentas con contabilidad.", color: "azul", fijada: true, etiqueta: "Oficina" }, y),
      base({ titulo: "Materiales", texto: "Comprar varillas, pintura roja y libretas de campo.", color: "verde", fijada: false, etiqueta: "Compras" }, g),
    ]));
    localStorage.setItem("agenda-demo-sembrado", "1");
  },
};
demo.canal && (demo.canal.onmessage = (e) => demo.avisar(e.data));
typeof window !== "undefined" && window.addEventListener("storage", (e) => {
  const col = (e.key || "").replace("agenda-demo-", "");
  if (COLECCIONES.includes(col)) demo.avisar(col);
});

// ------------------------------------------------------------------ Firebase
let fb = null; // módulos cargados

async function cargarFirebase() {
  const u = (m) => `https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${m}.js`;
  const [app, auth, fs] = await Promise.all([import(u("app")), import(u("auth")), import(u("firestore"))]);
  const a = app.initializeApp(CONFIG.firebase);
  const db = fs.initializeFirestore(a, {
    localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }), // funciona sin internet
  });
  fb = { app: a, appMod: app, auth: auth.getAuth(a), authMod: auth, db, fs };
  return fb;
}

export function fechaISO(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const Datos = {
  usuario: null,
  miembros: [],

  async iniciar() {
    if (modoDemo) {
      demo.sembrar();
      const u = localStorage.getItem("agenda-demo-usuario");
      this.miembros = [{ correo: "miguel@geodatum.do", nombre: "Miguel" }, { correo: "gerente@geodatum.do", nombre: "Gerente" }];
      if (u) this.usuario = this.miembros.find((m) => m.correo === u) || null;
      return !!this.usuario;
    }
    await cargarFirebase();
    const { authMod, auth } = fb;
    const u = await new Promise((res) => { const fin = authMod.onAuthStateChanged(auth, (x) => { fin(); res(x); }); });
    if (!u) return false;
    return this._conSesion(u);
  },

  async _conSesion(u) {
    const { fs, db } = fb;
    const correo = (u.email || "").toLowerCase();
    const snap = await fs.getDocs(fs.collection(db, "miembros"));
    this.miembros = snap.docs.map((d) => ({ correo: d.id.toLowerCase(), ...d.data() }));
    const yo = this.miembros.find((m) => m.correo === correo);
    if (!yo) { await this.salir(); throw new Error("Este correo no está autorizado en la agenda."); }
    this.usuario = { correo, nombre: yo.nombre || correo.split("@")[0] };
    return true;
  },

  async entrar(correo, clave) {
    correo = (correo || "").trim().toLowerCase();
    if (modoDemo) {
      const m = this.miembros.find((x) => x.correo === correo);
      if (!m) throw new Error("En la demostración entre como miguel@geodatum.do o gerente@geodatum.do (cualquier clave).");
      localStorage.setItem("agenda-demo-usuario", correo);
      this.usuario = m;
      return;
    }
    const { authMod, auth } = fb;
    try {
      const r = await authMod.signInWithEmailAndPassword(auth, correo, clave);
      await this._conSesion(r.user);
    } catch (e) {
      const c = e.code || "";
      if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found"))
        throw new Error("Correo o clave incorrectos.");
      if (c.includes("too-many-requests")) throw new Error("Demasiados intentos. Espere unos minutos.");
      if (c.includes("network")) throw new Error("Sin conexión a internet.");
      throw e;
    }
  },

  async cambiarClaveOlvidada(correo) {
    if (modoDemo) return;
    await fb.authMod.sendPasswordResetEmail(fb.auth, (correo || "").trim());
  },

  async salir() {
    this.usuario = null;
    if (modoDemo) { localStorage.removeItem("agenda-demo-usuario"); return; }
    await fb.authMod.signOut(fb.auth);
  },

  escuchar(col, cb) {
    if (modoDemo) {
      (demo.oyentes[col] ||= []).push(cb);
      cb(demo.leer(col));
      return () => { demo.oyentes[col] = demo.oyentes[col].filter((x) => x !== cb); };
    }
    const { fs, db } = fb;
    return fs.onSnapshot(fs.collection(db, col), { includeMetadataChanges: true }, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data(), _pendiente: d.metadata.hasPendingWrites })));
    }, (err) => console.error(col, err));
  },

  async guardar(col, obj) {
    const { id, _pendiente, ...datos } = obj;
    const final = marca(datos);
    if (!id) final.creadoPor = this.usuario.correo;
    if (modoDemo) {
      const lista = demo.leer(col);
      const nid = id || Math.random().toString(36).slice(2);
      const i = lista.findIndex((x) => x.id === nid);
      if (i >= 0) lista[i] = { ...lista[i], ...final, id: nid }; else lista.push({ ...final, id: nid });
      demo.escribir(col, lista);
      return nid;
    }
    const { fs, db } = fb;
    if (id) { await fs.setDoc(fs.doc(db, col, id), final, { merge: true }); return id; }
    const ref = fs.doc(fs.collection(db, col));
    fs.setDoc(ref, final); // no se espera: con mala señal se guarda local y sube al volver la conexión
    return ref.id;
  },

  async borrar(col, id) {
    if (modoDemo) { demo.escribir(col, demo.leer(col).filter((x) => x.id !== id)); return; }
    await fb.fs.deleteDoc(fb.fs.doc(fb.db, col, id));
  },

  // token de notificaciones de este dispositivo
  async registrarAvisos(token) {
    if (modoDemo || !token) return;
    const { fs, db } = fb;
    await fs.setDoc(fs.doc(db, "tokens", token), { correo: this.usuario.correo, actualizado: Date.now(), agente: navigator.userAgent.slice(0, 120) });
  },

  get fb() { return fb; },
};
