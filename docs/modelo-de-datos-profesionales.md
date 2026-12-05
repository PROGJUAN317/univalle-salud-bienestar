## Tabla `profesionales` (migración 002)

Profesionales de salud que atienden citas. Cada profesional es un usuario (`usuarios`) más su especialidad: aquí solo va lo propio del profesional, y los datos de la persona (documento, nombre, correo, contraseña) no se repiten.

| Columna | Tipo | Detalle |
| --- | --- | --- |
| `id` | `BIGINT` | Llave primaria generada |
| `usuario_id` | `BIGINT` | Referencia a `usuarios(id)`. No nulo y único |
| `especialidad` | `TEXT` | `psicologia` u `odontologia`, sin tildes |
| `activo` | `BOOLEAN` | Por defecto `TRUE` |
| `creado_en` | `TIMESTAMPTZ` | Por defecto `now()` |

Restricciones: `profesionales_usuario_fk`, `profesionales_usuario_unico` y `profesionales_especialidad_valida`.

### Decisiones

- **Un usuario es a lo sumo un profesional:** `usuario_id` es único.
- **El rol no se valida en la base:** que `usuarios.rol` sea `profesional` depende de otra tabla, así que lo valida el servicio que crea profesionales.
- **Sin borrado en cascada:** un profesional no se borra, se desactiva con `activo = FALSE`, para conservar el historial de citas. El servicio `agendarCita` comprueba que esté activo.
- **Especialidad como `TEXT` con `CHECK`**, igual que `rol` y `vinculo` en `usuarios`, para poder agregar otra con una migración pequeña.
