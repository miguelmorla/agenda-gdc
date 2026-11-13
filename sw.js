// Service worker: la app abre sin internet y recibe los avisos con la app cerrada.
const VERSION = "agenda-v1";
const ARCHIVOS = ["./", "index.html", "app.css", "app.js", "datos.js", "config.js", "manifest.webmanifest",
  "iconos/icono-192.png", "iconos/icono-512.png", "iconos/icono-96.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// archivos de la app: primero la red (para tomar las actualizaciones), si no hay señal, la copia guardada
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    const copia = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copia)); return r;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
// avisos enviados por el servidor (Firebase Cloud Messaging, mensajes de datos)
self.addEventListener("push", (e) => {
  let d = {};
  try { const j = e.data ? e.data.json() : {}; d = j.data || j.notification || j; } catch { d = { titulo: e.data && e.data.text() }; }
  const titulo = d.titulo || d.title || "Agenda GDC";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.cuerpo || d.body || "", icon: "iconos/icono-192.png", badge: "iconos/icono-96.png", tag: d.etiqueta || titulo, data: { url: d.url || "./" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if ("focus" in w) return w.focus();
    return self.clients.openWindow((e.notification.data && e.notification.data.url) || "./");
  }));
});
