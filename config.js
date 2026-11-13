// Configuración de la Agenda. Al activar Firebase, pegue aquí los datos de su proyecto
// (Firebase › Configuración del proyecto › Tus apps › Configuración del SDK).
// Mientras `firebase` esté vacío, la app funciona en MODO DEMOSTRACIÓN (los datos quedan solo en este navegador).
export const CONFIG = {
  nombreApp: "Agenda Geo Datum Center",
  zonaHoraria: "America/Santo_Domingo",
  firebase: {
    apiKey: "AIzaSyDXfE8h1J9lAXzbWB24a02q-v_KkE7sAp8",
    authDomain: "agenda-gdc.firebaseapp.com",
    projectId: "agenda-gdc",
    storageBucket: "agenda-gdc.firebasestorage.app",
    messagingSenderId: "8588780295",
    appId: "1:8588780295:web:df69c662cb833a79655ba2",
  },
  // Clave pública para notificaciones (Firebase › Cloud Messaging › Certificados push web).
  vapidKey: "BECAn8AGX-JQkNbZJb1ajs3dHw53KuyfK9ko2QPgoXzU77FT_GLDD-WtnaURFlmMc7Tb6o8K7xxUzdbIzFhHYXA",
};
