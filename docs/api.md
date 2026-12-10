# API de consulta de profesionales

Las rutas de consulta requieren una sesión válida sin cambio de contraseña pendiente y el permiso
`profesionales:consultar`, permitido a `paciente`, `profesional` y `administrador`. Las respuestas
dinámicas incluyen `Cache-Control: no-store`.

## `GET /api/especialidades`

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
