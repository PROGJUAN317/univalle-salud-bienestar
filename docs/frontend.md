# Contrato de autenticación del frontend

El cliente HTTP usa JSON y agrega el prefijo `/api` a las rutas. El servidor es la autoridad: la
validación del navegador replica sus reglas para ayudar a corregir el formulario, pero la interfaz
siempre conserva y muestra el mensaje devuelto por el servidor.

## Registro

`POST /api/auth/registro` recibe:

```json
{
  "tipo_documento": "CC",
  "numero_documento": "12345678",
  "nombre_completo": "Ana Prueba",
  "correo": "ana.prueba@correounivalle.edu.co",
  "fecha_nacimiento": "1995-06-15",
  "vinculo": "estudiante",
  "contrasena": "ClaveSegura9"
}
```

Reglas del esquema:

- `tipo_documento`: `CC`, `TI`, `CE` o `PA`.
- `numero_documento`: entre 4 y 20 caracteres ASCII alfanuméricos, sin espacios ni símbolos.
- `nombre_completo`: texto no vacío después de quitar espacios al principio y al final.
- `correo`: dirección con formato válido que termine en `@correounivalle.edu.co`, sin espacios.
- `fecha_nacimiento`: fecha existente con formato `AAAA-MM-DD`; no puede ser posterior al día actual
  de Bogotá.
- `vinculo`: `estudiante` o `trabajador`.
- `contrasena`: mínimo 8 caracteres, al menos una letra Unicode y un número.

La pantalla también solicita confirmar el correo y la contraseña. Son controles locales: se comparan
antes del envío y no forman parte del cuerpo de la petición. El formulario no solicita teléfono.

Respuestas consumidas por el frontend:

- **201**: `{ "mensaje": "..." }`. El registro no inicia sesión ni devuelve un token. La interfaz
  muestra el mensaje y pasa a Login.
- **400**: `{ "error": { "codigo", "mensaje", "detalles": [{ "campo", "mensaje" }] } }`.
  Cada detalle se muestra junto a su campo y recibe el foco el primer campo inválido.
- **409**: se muestra el mensaje general del servidor tal cual. No se intenta determinar si coincidió
  el documento o el correo.
- **429**: se muestra el mensaje del servidor y se usa `Retry-After`, en segundos, para deshabilitar
  el envío y mostrar la cuenta regresiva.

## Login

`POST /api/auth/login` recibe:

```json
{
  "tipo_documento": "CC",
  "numero_documento": "12345678",
  "contrasena": "ClaveSegura9"
}
```

El tipo y formato del documento siguen las mismas reglas que en el registro. La contraseña solo debe
contener al menos un carácter; no se exige en el login la política de contraseña usada al registrarse.

- **200**: `{ "token": "..." }`. El cliente conserva el token en `sessionStorage` y luego solicita
  `GET /api/auth/yo` para cargar el perfil y el rol informado por el servidor.
- **400**: los detalles del error se muestran en sus campos.
- **401**: se muestra el mensaje del servidor. Para credenciales inválidas, el mensaje contractual
  es `Documento o contraseña incorrectos.`.
- **429**: se muestra el mensaje del servidor y se usa `Retry-After`, en segundos, para controlar la
  cuenta regresiva.

## Perfil y estado de sesión

El menú usa `usuario.rol` obtenido de `/api/auth/yo`, nunca el rol del token. Si falta o es
desconocido, la interfaz falla cerrada y muestra únicamente una alerta y «Cerrar sesión», sin menú
ni contenido. Ante errores de `/yo` que no sean de sesión conserva la sesión y ofrece «Reintentar»
y «Cerrar sesión»; `SESION_EXPIRADA` y `SESION_NO_VALIDA` llevan al Login con «Tu sesión terminó.
Ingresa de nuevo.». Si una ruta protegida responde `403 CAMBIO_CONTRASENA_REQUERIDO`, el cliente
conserva la sesión y marca el perfil como bloqueado por cambio obligatorio: la aplicación fuerza
Perfil, limita el menú a esa pantalla y muestra el aviso de cambio de contraseña. No se muestra el
mensaje del `403` como error de la pantalla anterior ni se vuelve a solicitar `/yo`. Al cambiar la
contraseña correctamente, se quita el bloqueo y vuelve a habilitarse la navegación. Perfil muestra
los ocho campos de `/yo`, todos de solo lectura. El esquema detallado está documentado en
[autenticacion.md](./autenticacion.md).

En `PATCH /api/auth/contrasena`, los errores `400` conservan la sesión y muestran el mensaje del
servidor. `CONTRASENA_ACTUAL_INCORRECTA` se presenta en la alerta general de Perfil; los errores
`DATOS_INVALIDOS` con detalles para `contrasena_nueva` también se muestran junto a ese campo.

## Formato de errores

Las respuestas de error siguen esta forma:

```json
{
  "error": {
    "codigo": "CODIGO_DEL_ERROR",
    "mensaje": "Mensaje para la persona usuaria.",
    "detalles": [{ "campo": "correo", "mensaje": "Mensaje para ese campo." }]
  }
}
```

`detalles` puede omitirse. `Retry-After` se interpreta únicamente para respuestas `429`; el cliente
acepta el valor en segundos y la fecha HTTP estándar, convirtiendo esta última a segundos restantes.

## Consulta de eventos

El modo de comunidad de `frontend/src/pages/eventos/Events.tsx` obtiene la lista con
`api.get("/eventos")`. Usa los tipos `Evento` y `EventosRespuesta` de `frontend/src/lib/types.ts`;
los campos de la respuesta pertenecen al contrato del backend, no a los antiguos datos de ejemplo.
La fecha se presenta con la zona `America/Bogota`; si la descripción es `null`, se indica
«Descripción no disponible». También se muestran los cupos ocupados y restantes y el estado
cancelado mediante texto.

El botón «Inscribirme» envía `POST /api/eventos/:id/inscripciones`. En `201`, la tarjeta marca la
inscripción como activa, actualiza localmente los cupos ocupados y restantes y presenta confirmación,
sin volver a consultar el catálogo. Las respuestas `409 CUPOS_AGOTADOS`,
`409 INSCRIPCION_DUPLICADA` y `409 EVENTO_NO_DISPONIBLE` se muestran con los mensajes contractuales
de cupos agotados, inscripción activa, evento ocurrido o evento cancelado, según el código y estado
del evento. Los eventos sin cupos, ya inscritos, pasados o cancelados presentan su mensaje literal y
no permiten otro intento desde la tarjeta. Los `401` de sesión mantienen el manejo global que vuelve
a Login; los demás errores conservan el mensaje del servidor y, para `429`, se muestra el tiempo
indicado por `Retry-After` si viene en la respuesta.

Esta pantalla no solicita por separado `GET /api/eventos/:id`: no hay una vista de detalle
independiente en esta entrega. La cancelación de la inscripción propia está disponible en
«Mis inscripciones».

La gestión administrativa también consulta `GET /api/eventos` y presenta eventos activos y cancelados,
con fechas en `America/Bogota`, descripción y cupos. Ya no usa datos de ejemplo ni muestra el aviso de
vista previa. «Crear evento» envía `POST /api/eventos`; editar envía los campos del formulario con
`PATCH /api/eventos/:id`. Ambos validan nombre, fecha/hora futura y cupos enteros positivos; la fecha
incluye el offset `-05:00` y una descripción vacía se envía como `null`. Ante `200 { evento }` o
`201 { evento }`, actualizan la lista y muestran confirmación. Los errores conservan el formulario,
muestran el mensaje del servidor y, para `429`, incluyen `Retry-After`; los `401` mantienen el manejo
global de sesión. «Cancelar evento» usa `DELETE /api/eventos/:id`: el evento pasa a estado cancelado,
pero el registro y sus inscripciones se conservan. «Ver inscritos» consulta
`GET /api/eventos/:id/inscripciones` y presenta carga, error con reintento, lista vacía o personas con
estado de inscripción. Estas operaciones administrativas solo están disponibles para eventos activos,
excepto consultar inscritos, que también está disponible para los cancelados.

## Mis inscripciones y cancelación (D7c)

`frontend/src/pages/eventos/MisInscripciones.tsx` carga en paralelo
`GET /api/inscripciones` y `GET /api/eventos`; combina las inscripciones con los datos actuales de cupos
y presenta fechas en `America/Bogota`. Muestra carga, lista vacía o el mensaje del servidor con opción
de reintentar. El administrador limita la consulta a sus propias inscripciones mediante `usuario_id`;
pacientes y profesionales reciben las propias según el contrato del backend.

Cada inscripción conserva su estado (`activa` o `cancelada`). «Cancelar inscripción» solo aparece en
inscripciones activas cuyo evento no esté cancelado y envía `DELETE /api/inscripciones/:id`. Ante
`200`, se refleja inmediatamente el estado cancelado, se oculta la acción, se actualizan los cupos y
se presenta confirmación; después se vuelven a consultar inscripciones y eventos para sincronizar.
Los errores `404 INSCRIPCION_NO_ENCONTRADA`, `409 INSCRIPCION_YA_CANCELADA` y
`409 EVENTO_NO_DISPONIBLE` muestran el mensaje del servidor. Los `401` de sesión siguen el manejo
global que vuelve a Login; para `429` se conserva el mensaje y se presenta el tiempo de espera de
`Retry-After` cuando está disponible.

La acción «Volver a Eventos» retorna al catálogo comunitario. Desde allí se puede inscribir de nuevo
si el evento sigue disponible; al hacerlo, `Events` muestra la inscripción activa y los cupos
actualizados. La navegación de esta aplicación usa estado en `App.tsx`, no una URL por pantalla.

## Agendar cita: catálogo, disponibilidad y confirmación (D5a/D5b)

La pantalla `frontend/src/pages/citas/Schedule.tsx` consulta el catálogo y los horarios mediante el
cliente HTTP compartido. Las tres rutas requieren sesión válida, contraseña actualizada y permiso
`profesionales:consultar`, habilitado para `paciente`, `profesional` y `administrador`.

- `GET /api/especialidades` responde `{ "especialidades": ["psicologia", "odontologia"] }`.
- `GET /api/profesionales?especialidad=psicologia` filtra por una especialidad opcional y responde
  `{ "profesionales": [{ "id": "12", "nombre_completo": "Ana Prueba", "especialidad": "psicologia" }] }`.
  `id` es texto; la lista puede estar vacía y contiene solo profesionales y usuarios activos.
- `GET /api/profesionales/:id/disponibilidad?fecha=AAAA-MM-DD` responde
  `{ "fecha": "2026-12-09", "horarios": ["10:00", "11:00"] }`. `horarios` contiene solo las
  horas de inicio libres como texto `HH:00`, en hora de Bogotá; no incluye las horas ocupadas.

El backend calcula franjas de una hora de lunes a sábado, con inicios en punto desde las 10:00 hasta
las 19:00 inclusive, usando la zona UTC−05:00 de Bogotá. No ofrece franjas los domingos. La pantalla
presenta las horas con `Intl.DateTimeFormat` en `America/Bogota`, anclando cada texto de hora a la
fecha y al offset `-05:00`; infiere las franjas ocupadas de las diez posibles que no aparecen en la
respuesta y las deshabilita con la indicación «Ocupado». Si la lista recibida está vacía, muestra el
estado «Sin horas libres».

El calendario toma el día actual de `America/Bogota` y deshabilita domingos y fechas anteriores; el
servidor sigue siendo la autoridad y sus errores se muestran sin sustituir el mensaje. Para `400`
(`DATOS_INVALIDOS`), `403` (`SIN_PERMISO`), `404` (`PROFESIONAL_NO_ENCONTRADO`) y `429`, se conserva
el mensaje del servidor. Si un `429` incluye `Retry-After`, se muestra la cuenta regresiva y se
bloquea el reintento; sin esa cabecera, no se muestra temporizador. Los `401` de sesión
(`SESION_NO_VALIDA` o `SESION_EXPIRADA`) vuelven al Login con «Tu sesión terminó. Ingresa de nuevo.»
El `403 CAMBIO_CONTRASENA_REQUERIDO` lo resuelve globalmente `AuthContext`, no la pantalla.

La confirmación envía `POST /api/citas` con `profesional_id`, `inicio` ISO con offset `-05:00` y,
si tiene contenido, `motivo` recortado con `.trim()`. El botón solo se habilita si la selección
corresponde a una franja que aparece libre en la respuesta de disponibilidad y se deshabilita mientras
se envía. En un `201`, navega a «Mis citas» mediante `onDone`; si no se proporciona esa función,
muestra el mensaje de confirmación en la pantalla.

La respuesta de error conserva el mensaje del servidor. Ante `409 CONFLICTO_HORARIO`, limpia la hora
seleccionada y vuelve a consultar automáticamente la disponibilidad del mismo profesional y fecha;
otros errores, incluidos `400`, `403`, `404` y `429`, no borran la selección. Cuando un `429` incluye
`Retry-After`, se muestra la cuenta regresiva y se deshabilita el reintento hasta que termine. Los
`401` de sesión y el `403 CAMBIO_CONTRASENA_REQUERIDO` continúan bajo el manejo global del cliente.
Se retiró el aviso «Vista previa con datos de ejemplo» de esta pantalla porque el catálogo,
disponibilidad y agendamiento usan el backend; el aviso se mantiene en las demás pantallas con datos
de ejemplo, según la regla general siguiente.

# Mis citas (D5c-1 y D5c-2)

`frontend/src/pages/citas/Appointments.tsx` consulta `GET /api/citas?pagina=1&limite=50` y
`GET /api/profesionales` en paralelo mediante el cliente HTTP compartido. El listado devuelve
`{ datos, pagina, limite, total }`; cada cita contiene identificadores, instantes `inicio` y `fin`,
`motivo`, `estado` (`activa` o `cancelada`), `origen` y datos de creación/cancelación. La navegación
por páginas usa los valores devueltos por el servidor. El catálogo de profesionales es auxiliar: si
falla o no contiene al profesional, se muestra `Profesional #<id>` y el listado sigue disponible.

Las pestañas «Próximas», «Historial» y «Canceladas» filtran las citas reales de la página actual:
próximas son activas desde el momento actual, historial son activas anteriores y canceladas usan
`estado: "cancelada"`. El backend no ofrece un estado «Atendida». Las fechas y rangos horarios se
formatean en `America/Bogota`. Si `total` es cero se indica que no hay citas registradas; si la página
no contiene citas para la pestaña elegida, se indica que esa pestaña está vacía en la página actual.
Los errores del listado conservan el mensaje del servidor y ofrecen reintento; en `429`, se respeta
`Retry-After` si viene en la respuesta. Los `401` y el `403 CAMBIO_CONTRASENA_REQUERIDO` conservan el
manejo global de sesión.

Al seleccionar «Ver detalles» se consulta `GET /api/citas/:id`, que devuelve `{ cita }` con los
campos de la cita, incluidos profesional, `inicio`, `fin`, `motivo`, `estado`, `origen`, `creado_en`
y los campos de cancelación. Las fechas y el rango horario se presentan en `America/Bogota`; el
catálogo existente aporta el nombre y la especialidad del profesional, con el respaldo
`Profesional #<id>` si no está disponible. El detalle muestra carga, el mensaje del servidor y
reintento para `400`, `403`, `404` (incluido `CITA_NO_ENCONTRADA`) y `429`; para este último respeta
`Retry-After` si viene en la respuesta. Los `401` de sesión y el `403 CAMBIO_CONTRASENA_REQUERIDO`
siguen bajo el manejo global del cliente. El rol profesional también tiene «Mis citas» en su menú.
En citas activas futuras, «Cancelar cita» abre una confirmación con fecha, horario, profesional,
paciente y un motivo obligatorio de 1–500 caracteres después de recortar espacios. La acción envía
`POST /api/citas/:id/cancelacion` con `{ motivo }`; ante `200`, actualiza la cita en la lista, la
mueve a «Canceladas» y anuncia la confirmación. Los errores conservan el mensaje del servidor y el
motivo escrito; `429` respeta `Retry-After` y `401` conserva el manejo global de sesión. La
reprogramación está disponible para citas activas futuras. El formulario consulta
`GET /api/profesionales/:id/disponibilidad?fecha=AAAA-MM-DD`, muestra los horarios disponibles y
advierte si no hay franjas libres; las fechas se interpretan en `America/Bogota`. El motivo admite
hasta 500 caracteres y es obligatorio para el rol profesional, opcional para paciente y administrador.
La acción envía `PATCH /api/citas/:id/reprogramar` con `{ inicio, motivo? }`; `inicio` incluye el offset
`-05:00` y el motivo se recorta antes de enviarlo. Ante `200 { cita }`, actualiza la cita en la lista y
muestra confirmación. Los errores `400`, `403`, `404`, `409` y `503` conservan el mensaje del servidor
y los datos del formulario; `429` muestra `Retry-After`. Los `401` y el
`403 CAMBIO_CONTRASENA_REQUERIDO` mantienen el manejo global de sesión. Al estar conectada a datos
reales, la pantalla no muestra «Vista previa con datos de ejemplo».

# Cronograma profesional (D6-1)

`frontend/src/pages/citas/ScheduleGrid.tsx` consulta
`GET /api/cronograma?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` al abrir y al navegar semanas. El intervalo
se calcula de lunes a domingo en `America/Bogota`; «Hoy» vuelve a la semana actual. La respuesta
`{ citas }` se presenta en una grilla con fecha y horas en esa zona, el nombre del paciente (`paciente_nombre`), el
estado real y el motivo cuando existe.

Al seleccionar una cita se consulta `GET /api/citas/:id` y se muestra el detalle `{ cita }`:
identificador, paciente, fecha y horario, motivo, estado, origen, creación y datos de cancelación
cuando aplican. Ambas consultas muestran estado de carga, mensaje del servidor y reintento; para
`429` usan `Retry-After` cuando está presente. Los `401` y `403 CAMBIO_CONTRASENA_REQUERIDO` siguen
bajo el manejo global de `api.ts`. Reprogramar y cancelar quedan fuera de D6-1.

# Acciones del cronograma profesional (D6-2)

En el detalle de una cita activa, el profesional asignado puede reprogramar o cancelar. Para
reprogramar, `PATCH /api/citas/:id/reprogramar` recibe `{ inicio, motivo }`; `inicio` se construye
con la fecha y hora elegidas y el offset fijo de Bogotá (`-05:00`), y el motivo es obligatorio
para el profesional, con 1–500 caracteres después de recortar espacios. Una respuesta `200`
`{ cita }` actualiza el detalle y provoca una nueva consulta del cronograma.

La cancelación requiere confirmación explícita. `POST /api/citas/:id/cancelacion` recibe
`{ motivo }`, obligatorio y de 1–500 caracteres después de recortar espacios. La respuesta `200`
`{ cita }` refleja el estado `cancelada`, `cancelada_en` y `motivo_cancelacion`, y también recarga
el cronograma. Ambas acciones muestran el mensaje del servidor en errores `400`, `403 SIN_PERMISO`,
`404`, `409` y `503`; ante `429` respetan `Retry-After` cuando está presente. Los errores `401` y
`403 CAMBIO_CONTRASENA_REQUERIDO` mantienen el manejo global de `api.ts`.

# Aviso de datos de ejemplo

Toda pantalla que muestre datos ficticios o escritos directamente en el código debe incluir el aviso
**«Vista previa con datos de ejemplo»**. El aviso evita que la persona usuaria confunda una demostración
con información real del servicio. Se reutiliza el componente `AvisoVistaPrevia` de
`frontend/src/components/AvisoVistaPrevia.tsx`.

El aviso se mantiene mientras la pantalla muestre datos de ejemplo, incluso si combina esos datos con
información real, como el perfil devuelto por `GET /api/auth/yo`. Se quita únicamente cuando el contenido
ficticio de esa pantalla se haya reemplazado por datos obtenidos de la fuente real correspondiente.
No se muestra en Login ni Registro.

# Requisitos y comandos del frontend

## Requisitos previos

Para trabajar con el frontend se requiere:

- Node.js versión 20 o superior (`>=20`).
- npm, incluido con Node.js.

## Instalación de dependencias

Desde la carpeta `frontend`, ejecutar:

```bash
npm install
```

## Ejecución en desarrollo

Para iniciar el servidor de desarrollo:

```bash
npm run dev
```

## Verificación de tipos

Para comprobar los tipos de TypeScript:

```bash
npm run typecheck
```

## Ejecución de pruebas

Para ejecutar las pruebas automatizadas con Vitest:

```bash
npm test
```

La prueba `src/recursos-locales.test.ts` comprueba que los archivos `src/index.css` e `index.html` no contengan referencias a direcciones HTTP o HTTPS externas. Esta verificación ayuda a prevenir la carga de recursos desde dominios externos.

## Compilación para producción

Para generar la versión de producción:

```bash
npm run build
```

---

# Fuentes tipográficas

El frontend utiliza las fuentes **Poppins** para los títulos y **Lato** para los textos.

Ambas fuentes se incorporan mediante dependencias locales de Fontsource. Sus archivos se sirven desde el propio proyecto, sin depender de solicitudes a Google Fonts ni a otros dominios externos.

Esta configuración permite mantener una identidad tipográfica consistente y facilita el cumplimiento de una política de seguridad de contenido (CSP) que permita recursos del mismo origen mediante `'self'`.