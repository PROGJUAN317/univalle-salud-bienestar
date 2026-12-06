# 0012. Creación administrativa de profesionales con contraseña temporal

## Contexto

Se necesita crear cuentas de profesionales sin permitir que el cuerpo de la petición elija el rol o
el vínculo. No hay flujo de invitación por correo ni recuperación de contraseña por correo. La
persona profesional debe cambiar su contraseña antes de usar rutas de negocio.

## Decisión

Permitir que solo un administrador autenticado y con su contraseña actualizada use
`POST /api/profesionales`. El servidor genera una contraseña aleatoria temporal de 12 caracteres,
la guarda únicamente como hash bcrypt y crea el usuario con rol `profesional`, vínculo `trabajador`,
activo y `debe_cambiar_contrasena = true`.

La contraseña temporal se devuelve una sola vez en la respuesta `201` con `Cache-Control: no-store`.
Los registros ocultan el campo y el administrador debe entregar la contraseña por un canal seguro.
No se añade recuperación por correo.

### Beneficios

- No requiere servicio de correo, dependencias adicionales ni una migración.
- El servidor controla el rol, el vínculo y la contraseña inicial; el cambio obligatorio limita el
  uso de la credencial temporal.
- La contraseña no se almacena en texto plano ni se registra.

### Costos y limitaciones

- La contraseña temporal viaja en la respuesta al administrador y debe transmitirse después por un
  canal seguro.
- Si se pierde, no hay recuperación por correo ni otro flujo definido en este alcance.
- La creación depende de que el administrador copie y entregue la contraseña correctamente.

## Alternativa no elegida: enlace de invitación de un solo uso

Enviar un enlace por correo para que el profesional establezca su propia contraseña.

**Beneficio.** La contraseña elegida por la persona no se transmite al administrador ni aparece en
la respuesta de creación.

**Costo.** Requiere recopilar y verificar el correo, integrar el envío de mensajes, gestionar tokens
de un solo uso y su expiración, y añadir pruebas para el flujo de invitación y sus fallos. Se deja
fuera de este alcance.
