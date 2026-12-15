# Integración del frontend (diseño nexo UV) con el backend

El diseño salió de Figma Make (React + Vite + Tailwind 4) con datos de ejemplo. Esta guía explica
cómo quedó conectado y cómo se reparte el resto del trabajo entre tres personas.

| Parte | Qué cubre | Quién |
|---|---|---|
| **1 · Base y autenticación** | Estructura del front, build, Express, API client, login, registro, sesión | Hecha |
| **2 · Citas** | Agendar, mis citas, cronograma del profesional, agendar en representación | Persona B |
| **3 · Eventos y administración** | Eventos (paciente y admin), panel, profesionales, cambio de contraseña | Persona C |

Las partes 2 y 3 son independientes entre sí: tocan carpetas distintas. Ambas parten de la Parte 1.

---

## Parte 1 (hecha): qué quedó funcionando

- **Estructura.** El `App.tsx` único de 470 líneas se dividió en módulos por funcionalidad (mapa abajo)
  para que tres personas no editen el mismo archivo. El CSS (`src/index.css`) se mantiene tal cual.
- **Build y servidor.** `frontend/` es un proyecto Vite. `npm run build` genera `frontend/dist` y Express
  lo sirve (`backend/src/app.js`). El `Dockerfile` compila el front en una etapa propia y el CI
  compila el front (tipos + build) en cada PR.
- **Desarrollo.** Backend en `:3000` (`npm run dev`) y front en `:5173` (`npm run dev` en `frontend/`).
  Vite reenvía `/api` al backend, así que no hay CORS ni URLs absolutas.
- **Cliente de API** (`src/lib/api.ts`). Agrega el token, interpreta el formato de error del backend
  (`ApiError` con `codigo`, `mensaje`, `detalles`) y cierra la sesión si llega un 401 de sesión vencida.
- **Sesión** (`src/auth/AuthContext.tsx`). `useAuth()` y `useUsuario()`. El token (JWT de 8 h) se guarda
  en `sessionStorage`; al recargar se valida con `GET /api/auth/yo`.
- **Login y registro reales** (`pages/Login.tsx`, `pages/Register.tsx`) contra `/api/auth/login` y
  `/api/auth/registro`, con los errores del servidor mostrados bajo cada campo. Tras registrarse se
  vuelve al login con el documento prellenado (el backend no inicia sesión al registrar).
- **Rol real.** Antes el rol se inventaba según el prefijo del documento (800…, 900…). Ahora sale de
  `usuario.rol` y decide el menú y la pantalla inicial. Nombre, iniciales y fecha del encabezado
  también son reales.
- **Fuentes.** Las fuentes venían de `static.figma.com`, que la CSP del backend bloquea; se cambiaron
  por Google Fonts (DM Sans y Quicksand), ya permitido.

### Cuentas de prueba para ver cada vista

El registro solo crea pacientes, así que las vistas de profesional y administrador se ven con cuentas
de ejemplo. Se crean con `npm run seed` (desde `backend/`, después de `npm run migrate`; se puede repetir
sin duplicar). Contraseña de las cuatro: `Demo12345`.

| Vista | Tipo y número de documento | Entra a |
|---|---|---|
| Administrador | CC · 900000001 | Panel, agendar por alguien, citas, profesionales, eventos |
| Profesional (psicología) | CC · 800000001 | Cronograma, agendar cita, mis citas, eventos |
| Profesional (odontología) | CC · 800000002 | Cronograma, agendar cita, mis citas, eventos |
| Paciente | CC · 700000001 | Inicio, agendar, mis citas, eventos |

Son datos ficticios: nunca correr `--seed` contra una base real ni de producción.

### Cómo se usa desde cualquier pantalla

```tsx
import { api, ApiError } from "@/lib/api";
import { useUsuario } from "@/auth/AuthContext";

const usuario = useUsuario();                         // perfil de la persona con sesión
const citas = await api.get<Cita[]>("/citas");        // GET /api/citas, con token
try { await api.post("/citas", datos); }
catch (e) { if (e instanceof ApiError) mostrar(e.mensaje, e.mensajeDe("hora_inicio")); }
```

### Mapa de archivos

```
frontend/src/
  App.tsx                 enrutado por estado (Page) según rol          compartido, cambios mínimos
  index.css               estilos del diseño                            compartido, agregar al final
  lib/{api,types,nav}.ts  cliente HTTP, tipos, menú por rol             compartido
  auth/AuthContext.tsx    sesión                                        Parte 1
  components/ui.tsx       Icon, Logo, Field, PageTitle, Modal           compartido
  components/AppShell.tsx, WellbeingAssistant.tsx                       Parte 1
  pages/Login.tsx, Register.tsx, Welcome.tsx                            Parte 1 (la tarjeta "Próximamente" de Welcome es de la Parte 2)
  pages/citas/*           Schedule, Appointments, ScheduleGrid, Representation   Parte 2
  pages/eventos/Events.tsx                                              Parte 3
  pages/admin/*           AdminPanel, Professionals                     Parte 3
```

### Reglas para no pisarse

1. Cada persona trabaja en una rama propia que sale de la rama de la Parte 1.
2. Cada quien edita solo su carpeta. Si necesita cambiar un archivo compartido (`ui.tsx`, `api.ts`,
   `nav.ts`, `types.ts`, `index.css`), que el cambio sea pequeño, en su propio commit, y avise al equipo.
3. Estilos nuevos: añadir al final de `index.css` con prefijos propios y reutilizar las variables
   (`--ink`, `--blue`, `--red-brand`…) y las clases existentes (`surface`, `btn primary`, `field`…).
4. Nada de `localStorage` (salvo la preferencia de lectura en voz alta) ni de URLs absolutas a la API: siempre `api.*` desde `@/lib/api`.
5. Antes de abrir el PR: `cd frontend && npm run build` (tipos + build) debe pasar.

---

## Parte 2 · Citas

**Pantallas:** `pages/citas/` (`Schedule`, `Calendar`, `Appointments`, `ScheduleGrid`, `Representation`)
y la tarjeta «Próximamente» / «citas para hoy» de `pages/Welcome.tsx` (ya conectadas a la API).

**Qué está de ejemplo y hay que reemplazar por datos reales**

- `Schedule`: especialidades, lista de profesionales y horarios son fijos (`10:00`…`19:00`). Deben salir
  de la API (profesionales por especialidad y horas libres de la fecha elegida). El calendario arranca
  en mayo de 2025 (`new Date(2025, 4, 1)`): debe arrancar en el mes actual.
- `Appointments`: el listado, la cancelación y la reprogramación están conectados al backend. La
  búsqueda de disponibilidad para reprogramar usa la fecha elegida y el profesional de la cita.
- `ScheduleGrid`: semana fija «12–17 de mayo de 2025»; las flechas y «Hoy» no hacen nada.
- `Representation`: conectada. Busca a la persona por documento y agenda a su nombre (ver abajo).

**Endpoints conectados para citas.** `Appointments` lista con `GET /api/citas` y consulta
`GET /api/profesionales` para mostrar el nombre y la especialidad. Cancelar envía
`POST /api/citas/:id/cancelacion` con `{ motivo }`. Reprogramar consulta
`GET /api/profesionales/:id/disponibilidad?fecha=AAAA-MM-DD` y envía
`PATCH /api/citas/:id/reprogramar` con `{ inicio, motivo? }`; `inicio` lleva el offset `-05:00`
de `America/Bogota`. El motivo de reprogramación es obligatorio para el profesional asignado y
opcional para paciente y administrador. Un `200 { cita }` actualiza la cita en la lista; los errores
preservan el formulario y muestran el mensaje del servidor. Para `429` se presenta `Retry-After` y
los `401` mantienen el manejo global de sesión.

**Agendar por alguien** (solo administrador). `Representation` busca con
`GET /api/usuarios?documento=` y, al elegir a la persona, reutiliza `Schedule`, que envía
`POST /api/citas` con su `titular_id`. Un aviso visible en todos los pasos dice a nombre de quién se
agenda. La búsqueda no indica si la cuenta está inactiva: en ese caso el servidor rechaza la cita al
confirmar y la pantalla muestra su mensaje.

**Reglas de negocio que el front debe respetar y mostrar bien** (`docs/reglas-de-negocio.md`): no hay
dos citas activas cruzadas por profesional y la hora de fin es posterior a la de inicio. El diseño
asume atención de lunes a sábado, 10:00–20:00, con citas de una hora. Los errores 4xx del servidor se
muestran con `ApiError.mensaje` (no reescribirlos). Un profesional no puede agendarse a sí mismo.

**Hecho cuando:** las cinco pantallas funcionan con datos reales para los tres roles, no queda ningún
dato de ejemplo en el código y los errores del servidor (cruce de horario, sesión vencida) se ven en pantalla.

---

## Parte 3 · Eventos y administración

**Pantallas:** `pages/eventos/Events.tsx` (vista de paciente y vista `admin`), `pages/admin/AdminPanel.tsx`,
`pages/admin/Professionals.tsx` y la pantalla de cambio de contraseña obligatorio (nueva).

**Qué está de ejemplo y hay que reemplazar**

- `Events`: la vista comunitaria ya consulta eventos reales y permite inscribirse mediante el backend;
  tras el éxito actualiza localmente el estado de inscripción y los cupos de la tarjeta. La cancelación
  de la inscripción propia está conectada en «Mis inscripciones». La vista administrativa ya carga
  eventos reales y crea eventos mediante el backend; no usa los datos de ejemplo ni sus acciones falsas.
  También permite editar, cancelar y consultar inscritos mediante las rutas administrativas. El servidor
  es la autoridad para las reglas de cupos e inscripción única.
- `AdminPanel`: conectada. Muestra los conteos de `GET /api/metricas`.
- `Bitacora`: conectada. Lista `GET /api/auditoria` con filtros por acción y fechas, 20 por página.
- `Professionals`: conectada. Lista los profesionales activos con `GET /api/profesionales` y crea
  cuentas con `POST /api/profesionales`. La contraseña temporal de la respuesta `201` se muestra una
  sola vez, vive solo en el estado del diálogo y se descarta al cerrarlo.

- `Usuarios`: conectada. Busca con `GET /api/usuarios?documento=` y cambia el rol o el estado con
  `PATCH /api/usuarios/:id/rol` y `/estado`. La búsqueda no trae el rol ni el estado actual
  ([ADR 0018](./decisiones/0018-administracion-de-usuarios.md)), así que el diálogo no preselecciona
  ninguno; el resultado se muestra después de guardar. Si el administrador cambia su propia cuenta, la
  sesión se actualiza de inmediato.

**Cambio de contraseña obligatorio.** El perfil ya trae `debe_cambiar_contrasena`
(`useUsuario().debe_cambiar_contrasena`). Falta la pantalla que obligue a cambiarla antes de usar la
app (el backend aún no tiene el endpoint). `useAuth().refrescarPerfil()` sirve para actualizar el
perfil después de cambiarla.

**Endpoints:** las vistas comunitaria y administrativa consultan `GET /api/eventos`; la inscripción
comunitaria usa `POST /api/eventos/:id/inscripciones`, y «Mis inscripciones» usa
`GET /api/inscripciones` y `DELETE /api/inscripciones/:id`. La gestión administrativa crea eventos con
`POST /api/eventos` enviando `nombre`, `fecha_hora`, `cupos` y, opcionalmente, `descripcion`. La fecha
sin zona se construye en el frontend con el offset de Bogotá (`-05:00`). El backend responde
`201 { evento }`; errores de validación `400 DATOS_INVALIDOS` muestran el mensaje del servidor y
preservan el formulario; `401` mantiene el manejo global de sesión y `429` muestra `Retry-After`.
Editar envía los campos del formulario con `PATCH /api/eventos/:id`; una descripción vacía se envía
como `null`. La respuesta `200 { evento }` reemplaza la tarjeta, y los errores `400`, `403`, `404`,
`409` (`EVENTO_NO_DISPONIBLE` o `CUPOS_MENORES_QUE_INSCRITOS`), `429` y `503` conservan el formulario
y muestran el mensaje del servidor. Cancelar usa `DELETE /api/eventos/:id`; la respuesta deja el evento
en estado `cancelado` sin borrar el registro ni sus inscripciones. «Ver inscritos» consulta
`GET /api/eventos/:id/inscripciones`, que incluye inscripciones activas y canceladas. Ambas acciones
muestran errores del servidor; `429` presenta `Retry-After` y `401` mantiene la gestión global de sesión.

**Mis inscripciones (D7c):** `GET /api/inscripciones` y `GET /api/eventos` cargan las inscripciones
propias y sus cupos. La pantalla muestra estados activos/cancelados, fechas en `America/Bogota`,
carga, vacío y errores con reintento. «Cancelar inscripción» solo aparece para una inscripción activa
de un evento no cancelado y envía `DELETE /api/inscripciones/:id`; al responder `200`, actualiza
inmediatamente estado y cupos, muestra confirmación y sincroniza los datos. Los `401` conservan la
redirección global a Login; los `404` y `409` muestran el mensaje del servidor y los `429` muestran
`Retry-After` cuando viene en la respuesta. «Volver a Eventos» permite retornar al catálogo y volver
a inscribirse si hay disponibilidad; la gestión de errores de duplicado y cupos sigue siendo del
backend.

**Hecho cuando:** la inscripción comunitaria y la cancelación propia usan los endpoints reales y
presentan sus resultados y errores contractuales; el administrador gestiona eventos y profesionales
con datos reales, el panel muestra cifras reales y quien tiene `debe_cambiar_contrasena` no puede
pasar de esa pantalla.

---

## Decisiones tomadas en la Parte 1 (revisar si no convencen)

- **Sin react-router.** La navegación sigue siendo por estado (`Page`), como en el diseño original.
  Consecuencia: no hay URLs por pantalla ni botón «atrás» del navegador. Si se quiere, es una tarea
  aparte que toca `App.tsx` y `nav.ts`.
- **Token en `sessionStorage`** (se pierde al cerrar la pestaña) en vez de `localStorage`, por los
  equipos compartidos del campus. Cambiarlo es una línea en `lib/api.ts`.
- **El registro no inicia sesión**, tal como define el backend; el front lleva a la persona al login.
- Se quitó `.figma/`, `AGENTS.md`, `CLAUDE.md` y la configuración de Figma Make; el proyecto usa npm
  (como el backend) en lugar de pnpm.
