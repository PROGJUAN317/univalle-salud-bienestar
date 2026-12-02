# 0007. Autenticación vigente y perfil público

## Decisión: consultar el usuario en la base en cada petición protegida

El middleware verifica la firma HS256 y la expiración del JWT, toma el id de `sub` y consulta al
usuario por clave primaria en una sola consulta para cada petición protegida. Selecciona los ocho
campos del perfil y `activo`, sin leer el hash. Rechaza de forma uniforme las sesiones sin token
válido y los usuarios inexistentes o inactivos. `req.usuario` contiene solo `id`, `rol`, `activo` y
`debe_cambiar_contrasena`; la fila completa se guarda en `res.locals.filaUsuario` y solo `/yo` la
usa para construir el perfil público.

**Beneficio.** Una desactivación o un cambio de rol tiene efecto en la siguiente petición protegida,
sin esperar a que expire el token. Además, `/api/auth/yo` devuelve el perfil sin una segunda consulta.

**Costo aceptado.** En todas las peticiones protegidas se leen cuatro columnas adicionales del perfil,
aunque las rutas de negocio no las utilicen. La consulta omite datos sensibles y evita una segunda
consulta en `/api/auth/yo`.

**Alternativa: consultar solo el estado para autenticar y hacer otra consulta en `/yo`.**

**Beneficio.** Las demás rutas protegidas leen menos columnas y solo `/yo` recupera el perfil.

**Costo.** `/yo` hace dos consultas por clave primaria en lugar de una, con un viaje adicional a la
base.

**Alternativa: cargar el perfil completo solo en `/yo` y mantener otra consulta para el resto.**

**Beneficio.** Las rutas de negocio no leen las columnas personales del perfil.

**Costo.** El middleware tendría comportamiento distinto según la ruta y requeriría mantener dos
consultas y dos caminos de autenticación.

**Alternativa: confiar en el rol y estado incluidos en el token.**

**Beneficio.** Se evita la consulta a la base y se reduce la latencia.

**Costo.** Los cambios de rol y las desactivaciones no tendrían efecto hasta que expirara el token,
salvo que se agregara otro mecanismo de revocación.

## Decisión: exponer un perfil con lista explícita de ocho campos

`GET /api/auth/yo` devuelve únicamente `id`, `nombre_completo`, `correo`, `tipo_documento`,
`numero_documento`, `rol`, `vinculo` y `debe_cambiar_contrasena`. Una función `perfilPublico` copia
cada propiedad de forma explícita. La consulta de autenticación también lee `activo` para autorizar,
pero `perfilPublico` no lo devuelve. No se consultan `contrasena_hash`, fecha de nacimiento, fecha de
creación ni teléfono.

**Beneficio.** La respuesta es estable y no expone datos que el contrato no necesita, aunque cambie
la tabla.

**Costo.** Para incluir nuevos campos del perfil se deben actualizar el mapeo, la consulta, las
pruebas y la documentación deliberadamente.

**Alternativa: devolver todas las columnas salvo `contrasena_hash`.**

**Beneficio.** El perfil reflejaría automáticamente los campos disponibles.

**Costo.** Una migración podría exponer accidentalmente datos personales nuevos sin revisar el
contrato ni la interfaz.

## Decisión: permitir `/api/auth/yo` aunque se deba cambiar la contraseña

El endpoint de perfil no bloquea a quien tenga `debe_cambiar_contrasena = true`. El futuro PR 6
aplicará la restricción a las demás operaciones que correspondan.

**Beneficio.** La interfaz puede consultar el perfil y mostrar el flujo de cambio de contraseña.

**Costo.** Los endpoints protegidos futuros deben aplicar explícitamente la política de cambio
obligatorio; esta ruta por sí sola no la impone.

**Alternativa: bloquear todo acceso protegido hasta cambiar la contraseña.**

**Beneficio.** La cuenta solo podría realizar operaciones después de actualizar su clave.

**Costo.** La interfaz tendría que implementar un flujo especial para obtener el perfil y guiar el
cambio sin usar la ruta de perfil habitual.
