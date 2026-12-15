# Rutas de autenticación

## `POST /api/auth/registro`

Crea una cuenta de paciente. El registro no inicia sesión automáticamente.

### Cuerpo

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

El esquema valida el tipo y formato del documento, nombre, correo institucional, fecha no futura,
vínculo y contraseña. Los campos desconocidos, como `rol` y `telefono`, se ignoran. El servidor
siempre crea el rol `paciente`, deja la cuenta activa y establece `debe_cambiar_contrasena` en
`false`. La contraseña se guarda como hash bcrypt; nunca se registra ni se devuelve en claro.

### Respuestas

- **201 — cuenta creada**

  ```json
  { "mensaje": "Cuenta creada. Ahora puedes iniciar sesión." }
  ```

  El cuerpo contiene solo `mensaje`; no se devuelve un token, cookie, perfil ni id, y no se incluye
  la cabecera `Location`.

- **400 — datos inválidos**

  ```json
  {
    "error": {
      "codigo": "DATOS_INVALIDOS",
      "mensaje": "Hay datos por corregir.",
      "detalles": [
        {
          "campo": "correo",
          "mensaje": "Usa un correo que termine en @correounivalle.edu.co."
        }
      ]
    }
  }
  ```

- **409 — documento o correo ya registrados**

  ```json
  {
    "error": {
      "codigo": "CUENTA_EXISTENTE",
      "mensaje": "Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión."
    }
  }
  ```

  El código, estado y mensaje son iguales para ambos casos; no se indica cuál dato coincidió.

- **429 — límite de intentos**

  Se permiten diez intentos fallidos por dirección IP en quince minutos. Las respuestas 400 por
  datos inválidos y 409 por cuenta existente cuentan como fallidas; las respuestas exitosas 201 no
  consumen el límite. La respuesta 429 incluye `Retry-After` en segundos:

  ```json
  {
    "error": {
      "codigo": "LIMITE_DE_REGISTROS",
      "mensaje": "Has alcanzado el límite de intentos de registro. Intenta de nuevo más tarde."
    }
  }
  ```

  El límite reduce la velocidad de enumeración de cuentas: tanto los datos inválidos como una cuenta
  existente consumen un intento. No impide que una IP cree muchas cuentas válidas; el riesgo
  residual y sus mitigaciones se describen en [riesgos](./riesgos.md).

La restricción única de la base de datos protege documento y correo, incluso cuando dos peticiones
intentan registrar los mismos datos simultáneamente.

## `POST /api/auth/login`

Inicia sesión con tipo y número de documento y contraseña.

### Cuerpo

```json
{
  "tipo_documento": "CC",
  "numero_documento": "12345678",
  "contrasena": "ClaveSegura9"
}
```

### Respuestas

- **200 — inicio de sesión exitoso**

  ```json
  { "token": "<JWT>" }
  ```

  La respuesta contiene solo `token` y establece `Cache-Control: no-store`. El JWT usa HS256,
  vence en ocho horas y lleva el id como `sub`; no incluye perfil, rol ni hash.

- **400 — datos inválidos**

  Responde con `DATOS_INVALIDOS` y detalles en español que indican qué campo corregir.

- **401 — credenciales inválidas**

  Documento inexistente, contraseña incorrecta y cuenta inactiva responden exactamente igual:

  ```json
  {
    "error": {
      "codigo": "CREDENCIALES_INVALIDAS",
      "mensaje": "Documento o contraseña incorrectos."
    }
  }
  ```

- **429 — demasiados intentos**

  ```json
  {
    "error": {
      "codigo": "LIMITE_DE_LOGIN",
      "mensaje": "Demasiados intentos. Intenta de nuevo en unos minutos."
    }
  }
  ```

  La respuesta incluye `Retry-After` en segundos. Durante 15 minutos se permiten hasta cinco
  fallos por IP e identidad normalizadas y hasta treinta fallos por IP. Las respuestas exitosas no
  cuentan como fallos; al superar cualquiera de los límites, incluso una contraseña correcta queda
  bloqueada hasta que venza el contador.

El contador se mantiene en memoria de cada instancia del servidor; se reinicia al reiniciar el
proceso y no se comparte entre instancias. `TRUST_PROXY_HOPS=0` desactiva la confianza en proxies por
defecto. Solo se configura un número positivo detrás de proxies controlados para evitar que un cliente
falsifique `X-Forwarded-For`.

## `GET /api/auth/yo`

Devuelve el perfil de la persona autenticada. Requiere únicamente el encabezado:

```http
Authorization: Bearer <JWT>
```

El middleware verifica HS256 y la expiración, y consulta al usuario en la base en cada petición
protegida para que desactivaciones y cambios de rol tengan efecto inmediato. En esa única consulta
lee los ocho campos públicos más `activo`, sin leer el hash.

El middleware guarda la fila consultada en `res.locals.filaUsuario`. Solo esta ruta la usa para
construir el perfil mediante `perfilPublico`; las rutas de negocio deben usar `req.usuario`, que
contiene únicamente `id`, `rol`, `activo` y `debe_cambiar_contrasena`, y no deben leer
`res.locals.filaUsuario`.

- **200 — perfil actual**

  La respuesta establece `Cache-Control: no-store` y contiene solo estas ocho claves:

  ```json
  {
    "usuario": {
      "id": "42",
      "nombre_completo": "Ana Prueba",
      "correo": "ana.prueba@correounivalle.edu.co",
      "tipo_documento": "CC",
      "numero_documento": "12345678",
      "rol": "paciente",
      "vinculo": "estudiante",
      "debe_cambiar_contrasena": false
    }
  }
  ```

  No se devuelven `fecha_nacimiento`, `activo`, `creado_en`, `contrasena_hash` ni `telefono`.
  La ruta sigue disponible si `debe_cambiar_contrasena` es `true`, para que la interfaz pueda
  consultar el perfil y guiar el cambio obligatorio. Las rutas de negocio se protegen con el helper
  `protegida(accion)`, descrito en [roles y permisos](./roles-y-permisos.md).

- **401 — sesión no válida**

  Un token ausente, mal formado, con firma o algoritmo incorrectos, o asociado a un usuario
  inexistente o inactivo produce el mismo cuerpo:

  ```json
  {
    "error": {
      "codigo": "SESION_NO_VALIDA",
      "mensaje": "Sesión no válida. Inicia sesión de nuevo."
    }
  }
  ```

- **401 — sesión expirada**

  ```json
  {
    "error": {
      "codigo": "SESION_EXPIRADA",
      "mensaje": "Sesión no válida. Inicia sesión de nuevo."
    }
  }
  ```

## `PATCH /api/auth/contrasena`

Cambia la contraseña de la persona autenticada. Requiere `Authorization: Bearer <JWT>` y acepta:

```json
{
  "contrasena_actual": "ClaveActual9",
  "contrasena_nueva": "ClaveNueva8"
}
```

`contrasena_actual` es obligatoria. `contrasena_nueva` sigue la misma política del registro: mínimo
ocho caracteres, al menos una letra y al menos un número. La nueva debe ser distinta de la actual.
El servidor verifica primero la contraseña actual, guarda únicamente el hash nuevo y pone
`debe_cambiar_contrasena` en `false` en una sola sentencia `UPDATE`. No devuelve ni registra
contraseñas o hashes, y no emite otro token.

- **200 — contraseña actualizada**

  ```json
  { "mensaje": "Contraseña actualizada." }
  ```

  La respuesta establece `Cache-Control: no-store`.

- **400 — datos inválidos**

  Responde `DATOS_INVALIDOS` con detalles para campos ausentes o una contraseña nueva que no cumple
  la política.

- **400 — contraseña actual incorrecta**

  ```json
  {
    "error": {
      "codigo": "CONTRASENA_ACTUAL_INCORRECTA",
      "mensaje": "La contraseña actual no es correcta."
    }
  }
  ```

  Es 400, no 401: la sesión sigue siendo válida y el frontend reserva 401 para una sesión vencida o
  no válida.

- **400 — nueva contraseña igual a la actual**

  ```json
  {
    "error": {
      "codigo": "CONTRASENA_NUEVA_IGUAL",
      "mensaje": "La nueva contraseña debe ser distinta de la actual."
    }
  }
  ```

  Este error se comprueba solo después de verificar la contraseña actual, para no revelar la
  comparación cuando la actual es incorrecta.

- **401 — sesión no válida o expirada**

  Usa el mismo contrato de sesión descrito en `GET /api/auth/yo`.

- **429 — demasiados fallos de contraseña actual**

  ```json
  {
    "error": {
      "codigo": "LIMITE_DE_CAMBIO_CONTRASENA",
      "mensaje": "Demasiados intentos. Intenta de nuevo más tarde."
    }
  }
  ```

  La respuesta incluye `Retry-After` en segundos. Se permiten cinco fallos de contraseña actual
  por combinación de usuario autenticado e IP durante quince minutos. Solo
  `CONTRASENA_ACTUAL_INCORRECTA` cuenta como fallo; los errores de formato, de política y de nueva
  contraseña igual no consumen el límite. El contador está en memoria por instancia, se reinicia al
  reiniciar el proceso y no se comparte entre instancias.

## Cambio obligatorio de contraseña

Después de autenticar, las rutas de negocio protegidas con `protegida(accion)` comprueban
`req.usuario.debe_cambiar_contrasena`. Si vale `true`, responden 403 con
`CAMBIO_CONTRASENA_REQUERIDO` y `Debes cambiar tu contraseña antes de continuar.`. El orden de
errores es 401 por sesión, 403 por cambio pendiente y 403 por permiso.

`GET /api/auth/yo` y `PATCH /api/auth/contrasena` requieren autenticación, pero no aplican este
bloqueo: la persona debe poder ver su perfil y cambiar la contraseña. El mismo JWT sigue sirviendo
después del cambio. Los tokens emitidos antes del cambio no se revocan y permanecen válidos hasta
expirar, como se explica en [riesgos](./riesgos.md) y en el
[ADR 0010](./decisiones/0010-cambio-obligatorio-de-contrasena.md).

## Crear profesionales

`POST /api/profesionales` requiere una sesión y la acción `profesionales:gestionar`; solo puede
usarla un administrador que ya haya cambiado su contraseña. Recibe `tipo_documento`,
`numero_documento`, `nombre_completo`, `correo`, `fecha_nacimiento` y `especialidad`
(`psicologia` u `odontologia`). Los campos desconocidos, incluidos `rol`, `vinculo`, `contrasena` y
`activo`, se descartan. El servidor asigna el rol `profesional`, el vínculo `trabajador`, activa la
cuenta y exige cambiar la contraseña.

- **201 — profesional creado**

  La respuesta establece `Cache-Control: no-store` e incluye el profesional y su contraseña
  temporal:

  ```json
  {
    "profesional": {
      "id": "8",
      "usuario_id": "42",
      "nombre_completo": "Ana Prueba",
      "especialidad": "psicologia"
    },
    "contrasena_temporal": "Abcdef234567"
  }
  ```

  La contraseña temporal aparece solo en esta respuesta; en la base se guarda únicamente su hash y
  no se registra. El administrador debe entregarla al profesional por un canal seguro. No hay
  recuperación por correo. El profesional debe cambiarla antes de usar rutas de negocio. La decisión
  y la alternativa del enlace de invitación se registran en el
  [ADR 0012](./decisiones/0012-creacion-de-profesionales-con-contrasena-temporal.md).

- **400 — datos inválidos:** responde `DATOS_INVALIDOS` con detalles de los campos por corregir.
- **401 — sesión no válida:** usa el contrato de sesión descrito en `GET /api/auth/yo`.
- **403 — acceso bloqueado:** responde `CAMBIO_CONTRASENA_REQUERIDO` si el administrador aún debe
  cambiar su contraseña, o `SIN_PERMISO` si el rol no puede gestionar profesionales.
- **409 — documento o correo existentes:** responde `CUENTA_EXISTENTE`, con el mismo mensaje que el
  registro; no indica cuál dato está duplicado.

## Crear el primer administrador

No existe una ruta HTTP para crear administradores. El primer administrador se crea manualmente,
una sola vez, con el script `crear-primer-admin`. El script valida los mismos datos del registro,
crea una cuenta activa con vínculo `trabajador` y exige cambiar la contraseña antes de usar rutas
de negocio. Si ya existe un administrador, el script se niega a crear otro.

Para producción, sigue la [guía de despliegue](./despliegue.md), que no usa el `.env`. Con estos pasos,
confirma antes que `DATABASE_URL` apunta a tu rama de desarrollo de Neon, nunca a la principal. En el `.env` de la raíz, completa temporalmente estas variables:

- `PRIMER_ADMIN_TIPO_DOCUMENTO`
- `PRIMER_ADMIN_NUMERO_DOCUMENTO`
- `PRIMER_ADMIN_NOMBRE_COMPLETO`
- `PRIMER_ADMIN_CORREO`
- `PRIMER_ADMIN_FECHA_NACIMIENTO`
- `PRIMER_ADMIN_CONTRASENA`

Desde PowerShell, en la raíz del proyecto:

```powershell
Set-Location .\backend
npm run --silent crear-primer-admin
```

El éxito imprime `Administrador creado`. Ante un rechazo, imprime el motivo sin mostrar la
contraseña ni el hash y termina con un código distinto de cero. Después de cada intento, borra del
`.env` las seis variables `PRIMER_ADMIN_*`. Si debes corregir los datos y volver a intentarlo,
cárgalas solo para ese intento y vuelve a borrarlas al terminar. El script no modifica el archivo
`.env` por sí mismo.
