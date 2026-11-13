# Agenda Geo Datum Center

Agenda de citas, tareas y notas en común entre usted y el gerente, en tiempo real.
Se instala como app en Android, iPhone y PC desde el navegador; funciona sin señal y sincroniza al volver.

## Qué hace
- **Hoy**: citas del día, pendientes que vencen pronto, lo de mañana y las notas fijadas.
- **Agenda**: calendario del mes (deslice para cambiar de mes); cada cita con hora, lugar, cliente/expediente,
  para quién es (usted, el gerente o ambos) y recordatorio. Botón *Agregar a mi calendario* (.ics con alarma).
- **Tareas**: responsable, fecha límite, prioridad; filtros Pendientes / Mías / Del gerente / Hechas.
- **Notas en común**: se guardan solas mientras se escribe y el otro las ve al instante; colores, etiquetas y fijar.
  Si los dos editan la misma nota a la vez, avisa y deja ver la versión del otro.
- **Avisos**: cuando el otro agrega o cambia algo; antes de cada cita (aunque la app esté cerrada) y un resumen
  de tareas cada mañana a las 7:00.
- Cada cambio queda firmado con quién lo hizo y cuándo. Solo los dos correos autorizados pueden entrar.

## Activación (una sola vez, ~20 minutos)

### 1. Firebase (base de datos en línea, gratis)
1. Entre a https://console.firebase.google.com con su cuenta de Google → **Agregar proyecto** → nombre `agenda-gdc`
   (Google Analytics no hace falta).
2. **Authentication** → Comenzar → **Correo electrónico/contraseña** → Habilitar.
   En *Usuarios* → **Agregar usuario**: su correo y el del gerente, cada uno con su clave.
3. **Firestore Database** → Crear base de datos → modo **producción** → ubicación `us-east1`.
   En *Reglas*, pegue el contenido de `firestore.rules` y **Publicar**.
4. En Firestore cree la colección **miembros** con dos documentos: el **ID del documento es el correo**
   (en minúsculas) y un campo `nombre` (texto): por ejemplo `Miguel` y `Gerente`.
5. ⚙ **Configuración del proyecto** → *Tus apps* → icono **</>** (web) → registre la app → copie el bloque
   `firebaseConfig` y péguelo en `config.js`, dentro de `firebase: { ... }`.
6. Para los avisos: *Configuración del proyecto* → **Cloud Messaging** → *Certificados push web* → **Generar par de
   claves** → copie la clave en `vapidKey` de `config.js`.

### 2. Publicarla (GitHub Pages, gratis)
1. Cree un repositorio **público** en GitHub, por ejemplo `agenda-gdc`, y suba estos archivos.
   (Los datos no quedan en GitHub: están en Firebase, protegidos con las reglas.)
2. *Settings* → **Pages** → Source: **GitHub Actions**. Cada cambio se publica solo en
   `https://SU-USUARIO.github.io/agenda-gdc/`.
3. En Firebase → Authentication → *Configuración* → **Dominios autorizados**: agregue `SU-USUARIO.github.io`.

### 3. Recordatorios con la app cerrada
1. Firebase → *Configuración del proyecto* → **Cuentas de servicio** → *Generar nueva clave privada* (descarga un JSON).
2. En GitHub → *Settings* → *Secrets and variables* → *Actions*:
   - **Secret** `FIREBASE_SERVICE_ACCOUNT`: pegue todo el contenido del JSON.
   - **Variable** `AVISOS_ACTIVOS` = `si`.
3. La tarea «Recordatorios de la agenda» corre cada 10 minutos (GitHub puede atrasarla unos minutos; por eso el aviso
   puede llegar hasta ~6 minutos antes). Para una alarma exacta, use *Agregar a mi calendario* en la cita.

### 4. En cada teléfono
- **Android**: abra el enlace en Chrome → menú ⋮ → *Instalar app*.
- **iPhone**: abra el enlace en **Safari** → Compartir → *Agregar a inicio*, y ábrala desde el icono
  (los avisos en iPhone necesitan iOS 16.4 o más reciente y la app instalada así).
- Dentro de la app: menú ☰ → **Activar avisos en este equipo**.

## Archivos
| Archivo | Para qué |
|---|---|
| `index.html`, `app.css`, `app.js` | La app |
| `datos.js` | Conexión con Firebase (o modo demostración si `config.js` está vacío) |
| `config.js` | Datos de su proyecto de Firebase |
| `sw.js`, `manifest.webmanifest`, `iconos/` | Instalación, uso sin señal y avisos |
| `firestore.rules` | Seguridad: solo los correos de *miembros* |
| `scripts/` y `.github/workflows/recordatorios.yml` | Envío de los avisos programados |
| `.github/workflows/publicar.yml` | Publicación en GitHub Pages |

## Costos
Para dos personas todo queda dentro de los planes gratuitos de Firebase (plan Spark) y GitHub (repositorio público).
