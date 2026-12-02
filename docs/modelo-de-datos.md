# Modelo de datos

Se amplía con cada migración de `db/migrations/`.

## `usuarios` (migración 001)

Personas que usan la plataforma. Un mismo modelo para los tres roles.

| Columna | Tipo | Regla |
|---|---|---|
| `id` | identidad autogenerada | Clave primaria |
| `tipo_documento` | texto | `CC`, `TI`, `CE` o `PA` |
| `numero_documento` | texto | 4 a 20 letras o números, sin espacios |
| `nombre_completo` | texto | No vacío |
| `fecha_nacimiento` | fecha | Obligatoria; no puede ser futura según `America/Bogota`. La edad se calcula y no se almacena |
| `correo` | texto | Con forma de correo; único sin distinguir mayúsculas |
| `contrasena_hash` | texto | Hash bcrypt. Nunca la contraseña |
| `debe_cambiar_contrasena` | booleano | `false` por defecto |
| `rol` | texto | `paciente` (por defecto), `profesional` o `administrador` |
| `vinculo` | texto | Obligatorio para todos los roles: `estudiante` o `trabajador` |
| `activo` | booleano | `true` por defecto; se desactiva en vez de borrar |
| `creado_en` | fecha y hora | Automática |

**Unicidad:** el par (`tipo_documento`, `numero_documento`) no se repite, y el correo tampoco.

## `eventos` (migración 004)

Eventos de Bienestar Universitario a los que se inscriben las personas.

| Columna | Tipo | Regla |
|---|---|---|
| `id` | identidad autogenerada | Clave primaria |
| `nombre` | texto | No vacío |
| `descripcion` | texto | Opcional |
| `fecha_hora` | fecha y hora | Obligatoria; puede ser pasada |
| `cupos` | entero | Total de cupos; mayor que cero |
| `estado` | texto | `activo` (por defecto) o `cancelado` |
| `creado_por_id` | referencia a `usuarios.id` | Obligatorio; debe existir |
| `creado_en` | fecha y hora | Automática |

## `inscripciones` (migración 005)

Inscripciones de las personas a los eventos.

| Columna | Tipo | Regla |
|---|---|---|
| `id` | identidad autogenerada | Clave primaria |
| `evento_id` | referencia a `eventos.id` | Obligatorio; debe existir |
| `usuario_id` | referencia a `usuarios.id` | Titular de la inscripción. Obligatorio; debe existir |
| `estado` | texto | `activa` (por defecto) o `cancelada` |
| `origen` | texto | Obligatorio, sin valor por defecto: `autogestion` o `administrativa` |
| `inscrita_por_id` | referencia a `usuarios.id` | Obligatorio. Con `autogestion`, es el mismo titular |
| `cancelada_por_id` | referencia a `usuarios.id` | Obligatorio si está cancelada; vacío si está activa |
| `cancelada_en` | fecha y hora | Obligatoria si está cancelada; vacía si está activa |
| `creada_en` | fecha y hora | Automática |

**Unicidad:** una persona tiene como máximo una inscripción `activa` por evento. Las canceladas no cuentan.

## Decisiones

- **Inicio de sesión con tipo y número de documento**, como dice la propuesta. Por eso el par es único.
- **El dominio del correo institucional se valida en la aplicación (Zod), no en la base.** Cambiarlo no exige una migración nueva.
  La base solo garantiza que parezca un correo y que no se repita.
- **El vínculo es obligatorio y no define el rol.** Los valores son `estudiante` y `trabajador`; la administración crea profesionales y administradores como trabajadores.
- **La fecha de nacimiento es obligatoria; la edad no se almacena.** La base rechaza fechas posteriores al día actual de `America/Bogota`.
- **Se desactiva, no se borra.** Las citas y las inscripciones futuras apuntan a `usuarios.id`; borrar una persona rompería ese historial.
- **Solo se guardan los datos necesarios** (documento, nombre, fecha de nacimiento y correo). No se agregan teléfono, dirección ni datos de salud.
- **La migración 001 se ajusta antes de su primera fusión en `main`.** Así `main` recibe el esquema inicial acordado, sin una migración 002 correctiva. Después de fusionarla, no se edita; los cambios futuros van en una migración nueva.
- **La fecha futura de un evento se valida en el servicio, no en la base.** Los eventos pasados deben poder existir y actualizarse sin que una restricción los rechace.
- **La regla 4 se garantiza con un índice único parcial.** Solo incluye inscripciones activas, para permitir cancelar y volver a inscribirse sin borrar el historial.
- **El origen de una inscripción no tiene valor por defecto.** Quien la registra debe indicar si es autogestión o administrativa.
- **La regla 3 (cupos) se garantiza en el servicio.** Un `CHECK` no puede contar filas de otra tabla; se usa una transacción que bloquea el evento.

## Pendientes por confirmar

- Tipos de documento admitidos (`CC`, `TI`, `CE`, `PA`): ¿falta alguno, como PEP?
- Dominios de correo válidos para estudiantes y para trabajadores: se confirman al escribir la validación Zod.
- Lineamientos sobre datos personales (duda 6 de la propuesta, pendiente de la docente).
