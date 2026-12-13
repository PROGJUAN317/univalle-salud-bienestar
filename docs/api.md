# API de Univalle Salud y Bienestar

## Autenticación (`/api/auth/*`)

Estas rutas están documentadas en [`autenticacion.md`](./autenticacion.md):

- [`POST /api/auth/registro`](./autenticacion.md#post-apiauthregistro): crea una cuenta de paciente.
- [`POST /api/auth/login`](./autenticacion.md#post-apiauthlogin): inicia sesión y devuelve el token.
- [`GET /api/auth/yo`](./autenticacion.md#get-apiauthyo): perfil de la sesión actual.
- [`PATCH /api/auth/contrasena`](./autenticacion.md#patch-apiauthcontrasena): cambia la contraseña
  (obligatorio en cuentas con `debe_cambiar_contrasena`; ver
  [cambio obligatorio](./autenticacion.md#cambio-obligatorio-de-contraseña)).

Las rutas de negocio de este documento requieren el token de `login` y, si la cuenta debe cambiar
su contraseña, rechazan la petición con 403 hasta que lo haga. Roles y permisos:
[`roles-y-permisos.md`](./roles-y-permisos.md).

## `GET /api/salud`

Indica si el servicio y la base de datos responden. No requiere token. Sirve para revisar el sitio
publicado y para el escenario de fallo de la base.

| Situación | Código | Cuerpo |
|---|---|---|
| Todo funciona | 200 | `{"estado":"disponible","base_de_datos":"conectada"}` |
| La base no responde | 503 | `{"estado":"degradado","base_de_datos":"no_disponible"}` |

No se usa como *Health Check Path* en Render: ver [despliegue](./despliegue.md#4-crear-el-servicio-en-render).

## Profesionales (`/api/profesionales`)

- `POST /api/profesionales`: crea un profesional (solo administrador). Detalle en
  [`autenticacion.md`](./autenticacion.md#crear-profesionales) y
  [ADR 0012](./decisiones/0012-creacion-de-profesionales-con-contrasena-temporal.md).
- [`GET /api/profesionales`](#get-apiprofesionales) y
  [`GET /api/profesionales/:id/disponibilidad`](#get-apiprofesionalesiddisponibilidadfechaaaaa-mm-dd):
  consulta de profesionales y horas libres, más abajo en este documento.
- Modelo de datos: [`modelo-de-datos-profesionales.md`](./modelo-de-datos-profesionales.md).

## Usuarios (`/api/usuarios`)

Solo para administradores con la contraseña actualizada. Las respuestas incluyen
`Cache-Control: no-store`. Decisiones en el
[ADR 0018](./decisiones/0018-administracion-de-usuarios.md).

### `GET /api/usuarios?documento=`

Busca por número de documento exacto, sin importar el tipo, el rol ni el estado de la cuenta.
Devuelve como máximo 10 resultados y solo estos campos:

- **200**: `{ "usuarios": [{ "id": "7", "nombre_completo": "Ana Prueba", "tipo_documento": "CC", "numero_documento": "900123" }] }`.
  Sin coincidencias, la lista llega vacía.
- **400** `DATOS_INVALIDOS`: falta el documento o no tiene entre 4 y 20 letras o números.

### `PATCH /api/usuarios/:id/rol`

Cuerpo: `{ "rol": "paciente" | "profesional" | "administrador" }`.

### `PATCH /api/usuarios/:id/estado`

Cuerpo: `{ "activo": true | false }`. Desactivar no borra la cuenta ni su historial.

Respuestas de las dos rutas `PATCH`:

- **200**: `{ "usuario": { "id": "7", "nombre_completo": "Ana Prueba", "rol": "paciente", "activo": true } }`
- **400** `DATOS_INVALIDOS`: identificador, rol o estado inválidos.
- **401/403**: sesión no válida, cambio obligatorio de contraseña o rol sin permiso.
- **404** `USUARIO_NO_ENCONTRADO`.
- **409** `ULTIMO_ADMINISTRADOR`: el cambio dejaría el sistema sin administradores activos.
- **409** `PROFESIONAL_SIN_ESPECIALIDAD`: solo en `/rol`; la persona no tiene perfil profesional.

## `GET /api/auditoria`

Bitácora, del registro más reciente al más antiguo. Solo administradores (`auditoria:consultar`).
Decisiones en el [ADR 0019](./decisiones/0019-bitacora-y-metricas.md).

Filtros opcionales: `accion` (`usuario.crear`, `usuario.cambiar_rol`, `usuario.cambiar_estado`,
`profesional.crear`, `cita.agendar`, `cita.reprogramar`, `cita.cancelar`, `evento.crear`,
`evento.editar`, `evento.cancelar`, `inscripcion.crear` o `inscripcion.cancelar`), `desde` y `hasta` (`AAAA-MM-DD`, días completos de Bogotá), `pagina` (1 por
defecto) y `limite` (50 por defecto, máximo 100).

```json
{ "registros": [
  { "id": "5", "ocurrido_en": "2026-12-12T23:30:00.000Z", "accion": "usuario.cambiar_rol",
    "entidad": "usuario", "entidad_id": "7", "origen": "administrativa",
    "actor_id": "1", "actor_nombre": "Admin Demo", "titular_id": "7", "titular_nombre": "Ana Prueba" }
], "pagina": 1, "limite": 50, "total": 1 }
```

- **400** `DATOS_INVALIDOS`: acción, fecha, página o límite inválidos, o `hasta` anterior a `desde`.
- **401/403**: sesión no válida, cambio obligatorio de contraseña o rol sin permiso.

Los registros de eventos llevan `titular_id` y `titular_nombre` en `null`: no afectan a una persona.

## `GET /api/metricas`

Conteos para el panel, sin datos personales. Solo administradores (`metricas:consultar`).

```json
{ "metricas": {
  "usuarios": { "activos": 12, "inactivos": 2,
    "por_rol": { "paciente": 8, "profesional": 3, "administrador": 1 },
    "por_vinculo": { "estudiante": 7, "trabajador": 5 } },
  "citas": { "por_estado": { "activa": 9, "cancelada": 4 }, "proximas": 4,
    "proximas_por_especialidad": { "psicologia": 3, "odontologia": 1 } },
  "eventos": { "proximos": 6, "cupos": 40, "cupos_ocupados": 10 }
} }
```

`por_rol` y `por_vinculo` cuentan cuentas activas. Una cita pasada sigue como `activa`, así que
`proximas` cuenta solo las que aún no empiezan. `eventos` cuenta los activos que aún no ocurren.

## `POST /api/citas`

Agenda una cita activa. El cuerpo requiere `profesional_id` (ID positivo) e `inicio` (fecha y hora
ISO 8601 con zona horaria); `motivo` es opcional y admite hasta 500 caracteres. Un administrador
puede indicar `titular_id` para actuar en nombre de otra persona; el titular y el origen se resuelven
con `resolverTitular`. Los campos `paciente_id`, `creada_por_id` y `origen` enviados directamente
se ignoran. Sin `titular_id`, la cita queda en autogestión con la persona de la sesión como titular
y ejecutora.

- **201**: `{ "cita": { ... } }`
- **400**: cuerpo inválido, franja fuera del horario permitido o
  `FECHA_EN_EL_PASADO` si el inicio no es posterior al momento actual.
- **401/403**: sesión o autorización inválida.
- **404**: profesional inexistente o inactivo.
- **409**: la persona titular también es el profesional, o el horario se cruza con otra cita.

## `PATCH /api/citas/:id/reprogramar`

Reprograma una cita activa dentro del alcance del usuario: el paciente titular, el profesional
asignado o un administrador. El cuerpo requiere `inicio` como fecha y hora ISO 8601 con zona horaria;
`motivo` es opcional y admite hasta 500 caracteres. Si quien reprograma es el profesional asignado,
`motivo` es obligatorio. La cita conserva su identificador. El motivo se acepta en la solicitud,
pero actualmente no se almacena.

- **200**: `{ "cita": { ... } }`
- **400**: identificador, cuerpo o franja inválidos; si el inicio no es posterior al momento
  actual (`FECHA_EN_EL_PASADO`); también si el profesional asignado omite el motivo.
- **401/403**: sesión no válida o cambio obligatorio de contraseña.
- **404**: cita inexistente o fuera del alcance.
- **409**: cita cancelada, ya iniciada (`CITA_YA_OCURRIO`) o cruce de horario.
- **503**: base de datos no disponible.

## `POST /api/citas/:id/cancelacion`

Cancela una cita dentro del alcance del usuario: el paciente titular, el profesional asignado o un
administrador. El cuerpo requiere `motivo`, que se limpia de espacios sobrantes y debe quedar entre
1 y 500 caracteres. La cita se conserva y registra quién la canceló, cuándo y el motivo.

- **200**: `{ "cita": { ... } }` con `estado: "cancelada"`.
- **400**: identificador o motivo inválidos.
- **401/403**: sesión no válida o cambio obligatorio de contraseña.
- **404**: cita inexistente o fuera del alcance.
- **409**: la cita ya estaba cancelada o ya comenzó (`CITA_YA_OCURRIO`).
- **503**: base de datos no disponible.

## `GET /api/citas`

Cada cita incluye `paciente_nombre`, igual que en el detalle, en el cronograma y en las respuestas de
reprogramar y cancelar. Solo lo recibe quien ya puede ver la cita; no se envían documento ni correo.

Lista citas según el alcance de la sesión: el paciente ve las propias, el profesional ve las
asignadas a su perfil y aquellas donde es paciente, y el administrador ve todas. Incluye citas
activas y canceladas. Los filtros `desde` y `hasta` son opcionales, aceptan instantes ISO 8601 con
zona horaria y aplican inclusivamente sobre `inicio`. `limite` indica el tamaño de página (por
defecto 50, máximo 100) y `pagina` empieza en 1 (por defecto 1).

- **200**: `{ "datos": [{ ... }], "pagina": 1, "limite": 50, "total": 0 }`
- **400**: filtro inválido, `desde` posterior a `hasta`, o paginación fuera de rango.
- **401/403**: sesión o autorización inválida.

## `GET /api/citas/:id`

Devuelve una cita solo si está dentro del alcance del usuario. Si no existe o es ajena, responde
igual para no revelar su existencia.

- **200**: `{ "cita": { ... } }`
- **400**: identificador inválido.
- **401/403**: sesión o autorización inválida.
- **404**: cita inexistente o ajena.

## `GET /api/cronograma`

Devuelve las citas asignadas a la persona profesional de la sesión. Acepta `desde` y `hasta` como
fechas `AAAA-MM-DD`; se deben indicar juntas, el rango es inclusivo y no puede superar 31 días. Si
se omiten ambas, devuelve la semana actual (lunes a domingo) en `America/Bogota`. No admite
consultar el cronograma de otra persona ni de otros roles.

- **200**: `{ "citas": [{ ... }] }`
- **400**: fecha inválida, rango incompleto, invertido o superior a 31 días.
- **401**: sesión no válida.
- **403**: rol distinto de profesional o cambio obligatorio de contraseña.

## `GET /api/especialidades`

Las rutas de consulta de profesionales requieren una sesión válida sin cambio de contraseña
pendiente y el permiso `profesionales:consultar`, permitido a `paciente`, `profesional` y
`administrador`. Las respuestas dinámicas incluyen `Cache-Control: no-store`.

Devuelve todas las especialidades admitidas por la restricción de `profesionales.especialidad`.

- **200**: `{ "especialidades": ["psicologia", "odontologia"] }`
- **401**: sesión no válida.
- **403**: rol sin permiso o cambio obligatorio de contraseña.

## `GET /api/profesionales`

Lista profesionales y usuarios activos, ordenados por nombre. El filtro `especialidad` es opcional
y acepta `psicologia` u `odontologia`.

- **200**: `{ "profesionales": [{ "id": "8", "nombre_completo": "Ana Prueba", "especialidad": "psicologia" }] }`
- **400**: filtro inválido.
- **401/403**: sesión o autorización inválida.

## `GET /api/profesionales/:id/disponibilidad?fecha=AAAA-MM-DD`

Devuelve las horas de inicio libres del profesional para una fecha de Bogotá. Las franjas son de una
hora, desde las 10:00 hasta las 19:00; los domingos no hay franjas.

- **200**: `{ "fecha": "2026-12-14", "horarios": ["10:00", "11:00"] }`
- **400**: identificador o fecha inválidos; los errores siguen `{ "error": { "codigo", "mensaje", "detalles?" } }`.
- **401/403**: sesión o autorización inválida.
- **404**: el profesional no existe o está inactivo.

## Eventos e inscripciones

Todas las rutas requieren una sesión válida (`Authorization: Bearer <token>`) sin cambio de
contraseña pendiente. Las respuestas incluyen `Cache-Control: no-store` y los errores siguen
`{ "error": { "codigo", "mensaje", "detalles?" } }`. Las fechas se devuelven en ISO 8601 (UTC).

Errores comunes a todas las rutas:

- **401** `SESION_NO_VALIDA` o `SESION_EXPIRADA`: "Sesión no válida. Inicia sesión de nuevo."
- **403** `CAMBIO_CONTRASENA_REQUERIDO`: "Debes cambiar tu contraseña antes de continuar."
- **403** `SIN_PERMISO`: "No tienes permiso para realizar esta acción." (rol sin el permiso).
- **400** `DATOS_INVALIDOS`: "Hay datos por corregir.", con `detalles: [{ "campo", "mensaje" }]`.

Un evento se devuelve así (sin `creado_por_id` ni `creado_en`):

```json
{
  "id": "3",
  "nombre": "Taller de manejo del estrés",
  "descripcion": "Técnicas de respiración",
  "fecha_hora": "2026-12-20T20:00:00.000Z",
  "cupos": 20,
  "estado": "activo",
  "cupos_ocupados": 5,
  "cupos_restantes": 15
}
```

Una inscripción se devuelve con `id`, `evento_id`, `usuario_id`, `estado` (`activa` o `cancelada`),
`origen` (`autogestion` o `administrativa`), `inscrita_por_id`, `cancelada_por_id`, `cancelada_en`
y `creada_en`.

## `GET /api/eventos`

Lista todos los eventos, incluidos los cancelados y los pasados, ordenados por fecha. Permiso
`eventos:consultar` (los tres roles).

- **200**: `{ "eventos": [ <evento>, ... ] }`

## `GET /api/eventos/:id`

Devuelve un evento con sus cupos ocupados y restantes. Permiso `eventos:consultar`.

- **200**: `{ "evento": <evento> }`
- **400**: "El identificador del evento no es válido." (debe ser un entero positivo).
- **404** `EVENTO_NO_ENCONTRADO`: "El evento no existe."

## `POST /api/eventos`

Crea un evento. Solo `administrador` (permiso `eventos:gestionar`). Quien lo crea se toma de la
sesión; `estado`, `id` y `creado_por_id` enviados en el cuerpo se ignoran.

```json
{ "nombre": "Taller de manejo del estrés", "descripcion": "Opcional", "fecha_hora": "2026-12-20T15:00", "cupos": 20 }
```

- `fecha_hora` sin zona horaria se interpreta en hora de Bogotá (-05:00); también acepta una zona explícita.
- `cupos` acepta número o texto con un entero (`"20"`).
- **201**: `{ "evento": <evento> }`, con `estado: "activo"` y `cupos_ocupados: 0`.
- **400** `DATOS_INVALIDOS`, con el campo y uno de estos mensajes: "Escribe el nombre del evento.",
  "Los cupos deben ser un número entero mayor que 0.", "Indica la fecha y la hora del evento, por
  ejemplo 2026-12-20T15:00.", "La fecha del evento debe ser futura." o "La descripción debe ser texto."
- **403** `SIN_PERMISO`: si no es administrador.

## `PATCH /api/eventos/:id`

Edita un evento. Solo `administrador` (permiso `eventos:gestionar`). Es parcial: se envían solo los
campos que cambian, entre `nombre`, `descripcion` (`null` la borra), `fecha_hora` y `cupos`, con
los mismos formatos y mensajes que al crear. `estado`, `id` y `creado_por_id` se ignoran; para
cancelar se usa `DELETE`.

```json
{ "cupos": 30, "fecha_hora": "2026-12-22T09:30" }
```

El evento se bloquea mientras se edita, igual que al inscribirse, así que los cupos nunca quedan
por debajo de las inscripciones activas (regla 3).

- **200**: `{ "evento": <evento> }`
- **400** `DATOS_INVALIDOS`: un campo con formato o valor inválido (con `detalles`), o "Indica al
  menos un dato para cambiar: nombre, descripcion, fecha_hora o cupos."
- **403** `SIN_PERMISO`: si no es administrador.
- **404** `EVENTO_NO_ENCONTRADO`: "El evento no existe."
- **409** `EVENTO_NO_DISPONIBLE`: "Este evento fue cancelado." o "Este evento ya ocurrió."
- **409** `CUPOS_MENORES_QUE_INSCRITOS`: "Los cupos no pueden ser menos que las N inscripciones
  activas."

## `DELETE /api/eventos/:id`

Cancela un evento. Solo `administrador` (permiso `eventos:gestionar`). La fila no se borra: queda
con `estado: "cancelado"`, igual que `DELETE /api/inscripciones/:id`. Las inscripciones existentes
no se modifican y se siguen mostrando con el evento cancelado (decisión 2); desde ese momento no se
admiten inscripciones nuevas.

- **200**: `{ "evento": <evento> }`, con `estado: "cancelado"` y sus cupos ocupados.
- **400**: "El identificador del evento no es válido."
- **403** `SIN_PERMISO`: si no es administrador.
- **404** `EVENTO_NO_ENCONTRADO`: "El evento no existe."
- **409** `EVENTO_YA_CANCELADO`: "Este evento ya fue cancelado."
- **409** `EVENTO_NO_DISPONIBLE`: "Este evento ya ocurrió." (un evento pasado no se cancela).

## `GET /api/eventos/:id/inscripciones`

Lista quiénes están inscritos en un evento. Solo `administrador` (permiso `eventos:gestionar`).
Incluye las inscripciones canceladas, también si el evento está cancelado; primero las activas y
luego en orden de inscripción. Por minimización de datos solo trae el nombre: ni documento ni
correo.

```json
{ "participantes": [
  { "id": "3", "usuario_id": "10", "nombre_completo": "Ana Prueba", "estado": "activa",
    "origen": "autogestion", "creada_en": "2026-12-11T15:00:00.000Z", "cancelada_en": null }
] }
```

- **200**: `{ "participantes": [ ... ] }` (vacía si nadie se ha inscrito).
- **400**: "El identificador del evento no es válido."
- **403** `SIN_PERMISO`: si no es administrador.
- **404** `EVENTO_NO_ENCONTRADO`: "El evento no existe."

## `POST /api/eventos/:id/inscripciones`

Inscribe en un evento. Permiso `eventos:inscribirse` (los tres roles). El cuerpo es opcional:

- Sin `titular_id`: inscribe a quien tiene la sesión (`origen: "autogestion"`).
- Con `titular_id`: solo el administrador puede inscribir a otra persona (`origen: "administrativa"`).

```json
{ "titular_id": "12" }
```

Los cupos se reservan dentro de una transacción que bloquea el evento, así que dos peticiones
simultáneas no pueden sobrepasar el cupo (decisión 0015).

- **201**: `{ "inscripcion": <inscripción> }`
- **400**: identificador del evento inválido, `TITULAR_INVALIDO` ("El titular indicado no es
  válido.") o "El cuerpo de la petición debe ser un objeto."
- **403** `TITULAR_NO_PERMITIDO`: "No puedes actuar en nombre de otra persona."
- **404** `EVENTO_NO_ENCONTRADO` ("El evento no existe.") o `TITULAR_NO_ENCONTRADO` ("La persona
  indicada no existe o no está activa.").
- **409** `EVENTO_NO_DISPONIBLE`: "Este evento fue cancelado." o "Este evento ya ocurrió."
- **409** `CUPOS_AGOTADOS`: "Este evento ya no tiene cupos disponibles."
- **409** `INSCRIPCION_DUPLICADA`: "Ya tienes una inscripción activa en este evento."

## `GET /api/inscripciones`

Lista inscripciones, ordenadas por fecha del evento. En lugar de `evento_id`, cada una trae el
evento anidado: `"evento": { "id", "nombre", "fecha_hora", "estado" }`. Permiso `inscripciones:consultar` (los tres roles). Filtros
opcionales en la consulta: `usuario_id`, `evento_id` y `estado` (`activa` o `cancelada`).

- Paciente y profesional: siempre ven solo las suyas. Pedir las de otra persona con `usuario_id` responde 403 `TITULAR_NO_PERMITIDO`.
- Administrador: sin `usuario_id` ve todas; con `usuario_id`, las de esa persona.
- **200**: `{ "inscripciones": [ <inscripción con su evento>, ... ] }`
- **400**: "El identificador de la persona no es válido.", "El identificador del evento no es
  válido." o "El estado debe ser activa o cancelada."

## `DELETE /api/inscripciones/:id`

Cancela una inscripción; la fila no se borra, queda con `estado: "cancelada"`, quién la canceló y
cuándo. Permiso `inscripciones:cancelar` (los tres roles): cada persona cancela las suyas y el
administrador cualquiera.

- **200**: `{ "inscripcion": <inscripción cancelada> }`
- **400**: "El identificador de la inscripción no es válido."
- **404** `INSCRIPCION_NO_ENCONTRADA`: "La inscripción no existe." También si la inscripción es de
  otra persona, para no revelar que existe.
- **409** `INSCRIPCION_YA_CANCELADA`: "Esta inscripción ya fue cancelada."
- **409** `EVENTO_NO_DISPONIBLE`: "Este evento fue cancelado." (la inscripción se conserva).
