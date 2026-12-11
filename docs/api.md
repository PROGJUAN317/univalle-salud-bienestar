# API de Univalle Salud y Bienestar

## `POST /api/citas`

Agenda una cita activa. El cuerpo requiere `profesional_id` (ID positivo) e `inicio` (fecha y hora
ISO 8601 con zona horaria); `motivo` es opcional y admite hasta 500 caracteres. Un administrador
puede indicar `titular_id` para actuar en nombre de otra persona; el titular y el origen se resuelven
con `resolverTitular`. Los campos `paciente_id`, `creada_por_id` y `origen` enviados directamente
se ignoran. Sin `titular_id`, la cita queda en autogestión con la persona de la sesión como titular
y ejecutora.

- **201**: `{ "cita": { ... } }`
- **400**: cuerpo inválido o franja fuera del horario permitido.
- **401/403**: sesión o autorización inválida.
- **404**: profesional inexistente o inactivo.
- **409**: la persona titular también es el profesional, o el horario se cruza con otra cita.

## `PATCH /api/citas/:id/reprogramar`

Reprograma una cita activa dentro del alcance del usuario: el paciente titular, el profesional
asignado o un administrador. El cuerpo requiere `inicio` como fecha y hora ISO 8601 con zona horaria;
`motivo` es opcional y admite hasta 500 caracteres. Si quien reprograma es el profesional asignado,
`motivo` es obligatorio. La cita conserva su identificador.

- **200**: `{ "cita": { ... } }`
- **400**: identificador, cuerpo o franja inválidos; también si el profesional asignado omite el motivo.
- **401/403**: sesión no válida o cambio obligatorio de contraseña.
- **404**: cita inexistente o fuera del alcance.
- **409**: cita cancelada o cruce de horario.
- **503**: base de datos no disponible.

## `POST /api/citas/:id/cancelacion`

Cancela una cita dentro del alcance del usuario: el paciente titular, el profesional asignado o un
administrador. El cuerpo requiere `motivo`, que se limpia de espacios sobrantes y debe quedar entre
1 y 500 caracteres. La cita se conserva y registra quién la canceló, cuándo y el motivo.

- **200**: `{ "cita": { ... } }` con `estado: "cancelada"`.
- **400**: identificador o motivo inválidos.
- **401/403**: sesión no válida o cambio obligatorio de contraseña.
- **404**: cita inexistente o fuera del alcance.
- **409**: la cita ya estaba cancelada.
- **503**: base de datos no disponible.

## `GET /api/citas`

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

- **200**: `{ "fecha": "2026-12-07", "horarios": ["10:00", "11:00"] }`
- **400**: identificador o fecha inválidos; los errores siguen `{ "error": { "codigo", "mensaje", "detalles?" } }`.
- **401/403**: sesión o autorización inválida.
- **404**: el profesional no existe o está inactivo.
