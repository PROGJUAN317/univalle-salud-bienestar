# Roles, permisos y titularidad

## Conceptos

- **Rol:** clasifica a la persona usuaria y define las acciones que puede intentar realizar. El
  sistema tiene exactamente tres roles: `paciente`, `profesional` y `administrador`.
- **Permiso:** autoriza una acción general, como consultar citas o gestionar eventos. La función
  pura `puede(rol, accion)` consulta la matriz de este documento y deniega por defecto los roles o
  acciones desconocidos.
- **Titularidad:** determina a quién pertenecen los datos concretos de una cita o inscripción. Tener
  permiso para una acción no autoriza a consultar ni modificar los datos de cualquier persona.

La autorización completa se resuelve en dos capas:

1. `puede(rol, accion)` verifica si el rol permite la acción general. Esta capa se implementa en
   `backend/src/services/permisos.js`.
2. `puedeSobre(usuario, accion, recurso)` verifica si la persona puede realizar la acción sobre
   ese recurso según su titularidad.

El middleware `autorizar(accion)` se monta después de `autenticar` y aplica la primera capa usando
el rol vigente de `req.usuario`. Si falta la persona autenticada, responde 401. Si la acción no está
configurada o el rol no tiene el permiso, responde 403.

## Protección estándar de rutas de negocio

Toda ruta de negocio autenticada debe usar `protegida(accion)`. La fábrica enlaza las dependencias de
autenticación una vez y devuelve el helper que se expande a los middlewares en este orden:
`autenticar` → `exigirContrasenaActualizada` → `autorizar(accion)`.

En un módulo de rutas:

```js
const { crearProtegida } = require('../middlewares/protegida');

const protegida = crearProtegida({ usuariosRepository, config, logger });

router.get('/citas', ...protegida('citas:consultar'), controlador);
```

Así la petición recibe primero 401 si la sesión no es válida; luego 403
`CAMBIO_CONTRASENA_REQUERIDO` si debe cambiar la contraseña; y finalmente 403 `SIN_PERMISO` si el
rol no puede realizar la acción. No montes `autorizar` directamente en una ruta de negocio: hacerlo
omitiría el cambio obligatorio.

`GET /api/auth/yo` y `PATCH /api/auth/contrasena` son excepciones intencionales: se autentican, pero
no usan `protegida`, para permitir consultar el perfil y completar el cambio. Las rutas públicas de
registro e inicio de sesión tampoco requieren autenticación.

## Forma de los recursos

Los servicios deben pasar a `puedeSobre(usuario, accion, recurso)` un objeto con estos campos:

- **Cita:** `{ paciente_id, profesional_usuario_id }`. `paciente_id` identifica al titular de la cita
  y `profesional_usuario_id` identifica al usuario profesional asignado.
- **Inscripción:** `{ usuario_id }`. `usuario_id` identifica al titular de la inscripción.

Los nombres son `snake_case` y deben coincidir con las columnas de la base de datos. Los
identificadores pueden llegar como números o como texto; su tipo no cambia la identidad. No se debe
pasar el objeto completo de la fila si no se necesita para decidir la titularidad.

`mismoId(a, b)` compara los identificadores después de convertirlos a texto. Si alguno es `null` o
`undefined`, devuelve `false`; dos valores ausentes nunca se consideran el mismo identificador.

## Decisión sobre un recurso

`puedeSobre(usuario, accion, recurso)` primero exige que `puede(usuario.rol, accion)` permita la
acción. Luego aplica estas reglas:

- Para `citas:consultar`, `citas:reprogramar` y `citas:cancelar`, permite al titular (`paciente_id`)
  o al profesional asignado (`profesional_usuario_id`).
- Para `citas:cronograma`, solo el profesional asignado puede consultar su cronograma.
- Para `inscripciones:consultar` e `inscripciones:cancelar`, permite al titular (`usuario_id`).
- El administrador puede actuar sobre cualquier recurso para una acción que tenga permitida; esto
  no convierte al administrador en titular.
- Una acción sin regla de titularidad, una acción desconocida o un recurso ausente se deniega.

Cuando el recurso existe pero pertenece a otra persona, la ruta o el servicio debe responder **404,
no 403**, igual que cuando el recurso no existe. Así no se revela si el registro ajeno está presente.

## Resolución del titular de una operación

`resolverTitular(usuario, titularSolicitadoId)` determina el titular y el origen antes de que el
servicio guarde la cita o inscripción:

1. El `usuario.id` autenticado debe ser un entero positivo o una cadena que cumpla
   `/^[1-9]\d*$/`; si no, falla con 401 `SESION_NO_VALIDA`.
2. Solo `undefined` significa que no se solicitó otro titular y resuelve a
   `{ titularId: usuario.id, origen: 'autogestion' }`.
3. Si se proporcionó un titular, debe ser un entero positivo o una cadena que cumpla
   `/^[1-9]\d*$/`. `null`, cadena vacía, espacios, ceros, negativos, decimales, cadenas con ceros
   iniciales y otros tipos producen 400 `TITULAR_INVALIDO` con
   `El titular indicado no es válido.` para todos los roles.
4. Si el ID solicitado es el propio, resuelve como `autogestion`.
5. Si es ajeno, solo el administrador puede continuar; los demás reciben 403 `TITULAR_NO_PERMITIDO`
   y `No puedes actuar en nombre de otra persona.`. Para el administrador resuelve
   `{ titularId: titularSolicitadoId, origen: 'administrativa' }`.

Este control evita la suplantación: el servicio debe usar el titular resuelto, no confiar en un ID
de titular enviado libremente por un paciente o profesional. La función no consulta la base ni
comprueba si el titular existe o está activo; eso corresponde al servicio de citas o eventos.

## Evitar autoasignación profesional

`validarNoAutoAsignacion(titularId, profesionalUsuarioId)` compara ambos IDs con `mismoId`. Si
pertenecen a la misma persona, devuelve `validar: false` y
`No puedes agendar una cita contigo mismo como profesional.`.
## Matriz de permisos por acción

| Acción | Paciente | Profesional | Administrador |
|---|:---:|:---:|:---:|
| `citas:consultar` | Sí | Sí | Sí |
| `citas:agendar` | Sí | Sí | Sí |
| `citas:reprogramar` | Sí | Sí | Sí |
| `citas:cancelar` | Sí | Sí | Sí |
| `eventos:consultar` | Sí | Sí | Sí |
| `eventos:inscribirse` | Sí | Sí | Sí |
| `inscripciones:consultar` | Sí | Sí | Sí |
| `inscripciones:cancelar` | Sí | Sí | Sí |
| `perfil:propio` | Sí | Sí | Sí |
| `profesionales:consultar` | Sí | Sí | Sí |
| `citas:cronograma` | No | Sí | No |
| `eventos:gestionar` | No | No | Sí |
| `profesionales:gestionar` | No | No | Sí |
| `usuarios:buscar` | No | No | Sí |
| `usuarios:gestionar` | No | No | Sí |
| `auditoria:consultar` | No | No | Sí |
| `metricas:consultar` | No | No | Sí |

## Uso actual de `profesionales:gestionar`

La ruta `POST /api/profesionales` usa esta acción mediante `protegida('profesionales:gestionar')`.
Solo el rol `administrador` puede crear profesionales. La ruta asigna el rol y el vínculo
`trabajador` en el servidor; el cuerpo no puede elegirlos. La cuenta queda con cambio obligatorio
de contraseña. La entrega de la contraseña temporal está documentada en el
[ADR 0012](./decisiones/0012-creacion-de-profesionales-con-contrasena-temporal.md).

## Uso actual de `usuarios:buscar` y `usuarios:gestionar`

| Ruta | Acción |
|---|---|
| `GET /api/usuarios?documento=` | `usuarios:buscar` |
| `PATCH /api/usuarios/:id/rol` | `usuarios:gestionar` |
| `PATCH /api/usuarios/:id/estado` | `usuarios:gestionar` |

Las tres usan `protegida(accion)`, así que paciente y profesional reciben 403. Reglas adicionales:

- Siempre debe quedar al menos un administrador activo. Un administrador puede quitarse el rol o
  desactivarse solo si queda otro.
- Solo puede pasar a `profesional` quien ya tiene un perfil con especialidad. Las cuentas
  profesionales nuevas se crean con `POST /api/profesionales`.
- Cuando un profesional cambia de rol o queda inactivo, su perfil también se desactiva y deja de
  aparecer para agendar. Si recupera el rol y el estado, vuelve a aparecer.
- `autenticar` lee el rol y el estado en cada petición, por lo que el cambio aplica desde la
  siguiente petición de la persona, aunque su token siga vigente.

El detalle de las decisiones está en el
[ADR 0018](./decisiones/0018-administracion-de-usuarios.md).

## Uso actual de `auditoria:consultar` y `metricas:consultar`

`GET /api/auditoria` y `GET /api/metricas` usan `protegida(accion)`: solo entra el administrador. La
bitácora registra cuentas creadas, profesionales creados y cambios de rol o estado. Citas, eventos e
inscripciones aún no se registran ([ADR 0019](./decisiones/0019-bitacora-y-metricas.md)).

## Límites de la matriz

- Los permisos comunes permiten intentar la operación, pero no conceden acceso general a datos de
  otras personas.
- El rol `administrador` no convierte a la persona en paciente ni le otorga titularidad sobre citas
  o inscripciones de terceros. La representación administrativa debe comprobarse mediante
  titularidad y guardar quién ejecutó la operación.
- Los permisos de citas o inscripciones no sustituyen las reglas de negocio, la validación del
  recurso ni los controles de titularidad.
- El permiso `perfil:propio` se refiere al perfil de la persona autenticada, no a perfiles ajenos.
- Toda acción que no aparezca en la matriz se deniega por defecto.
