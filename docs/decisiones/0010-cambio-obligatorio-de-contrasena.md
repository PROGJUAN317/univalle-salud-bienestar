# 0010. Cambio obligatorio de contraseña y vigencia de JWT

## Contexto

Las cuentas creadas por administración pueden tener `debe_cambiar_contrasena = true`. El
middleware `autenticar` consulta el estado actual de la persona en cada petición, y los JWT vencen
a las ocho horas, pero no existe revocación individual de tokens.

## Decisión

Las rutas de negocio protegidas usan `protegida(accion)`, que aplica en orden `autenticar`,
`exigirContrasenaActualizada` y `autorizar(accion)`. Si la cuenta tiene un cambio pendiente, la ruta
responde 403 `CAMBIO_CONTRASENA_REQUERIDO`. `GET /api/auth/yo` y `PATCH /api/auth/contrasena` quedan
fuera de ese bloqueo para que la interfaz pueda consultar el perfil y completar el cambio.

El endpoint verifica la contraseña actual, compara la nueva con el texto actual y actualiza el hash
y `debe_cambiar_contrasena = false` en una sola sentencia. No emite otro JWT: el token actual sigue
funcionando tras el cambio. Los códigos de error del servicio son constantes junto a su lógica y se
documentan en [autenticación](../autenticacion.md).

### Beneficios

- No requiere una migración de base de datos.
- La bandera de la base aplica el bloqueo inmediatamente en las peticiones siguientes.
- La persona puede cambiar la contraseña y continuar con el mismo token, sin un flujo adicional de
  inicio de sesión.

### Costos y limitaciones

- Un JWT emitido antes del cambio sigue válido hasta su expiración de ocho horas; cambiar la
  contraseña no revoca sesiones existentes.
- Las rutas de negocio futuras deben usar el helper estándar para no omitir el bloqueo.

## Alternativa no elegida: revocar tokens anteriores al cambio

Guardar la fecha del último cambio de contraseña en la base y rechazar JWT cuyo `iat` sea anterior.

**Beneficio.** El cambio de contraseña invalidaría de inmediato los tokens existentes.

**Costo.** Requiere una nueva migración, leer y comparar la fecha en cada petición autenticada, y
probar el comportamiento de expiración y los límites de tiempo. Se descarta en este alcance para
mantener el cambio pequeño; la migración inicial 001 no se modifica después de fusionarse.
