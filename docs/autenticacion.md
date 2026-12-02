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

  Se permiten cinco intentos por dirección IP en quince minutos. Al superar el límite:

  ```json
  {
    "error": {
      "codigo": "LIMITE_DE_REGISTROS",
      "mensaje": "Has alcanzado el límite de intentos de registro. Intenta de nuevo más tarde."
    }
  }
  ```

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
  La ruta sigue disponible si `debe_cambiar_contrasena` es `true`; el PR 6 decidirá qué otras
  operaciones se restringen en ese estado.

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
