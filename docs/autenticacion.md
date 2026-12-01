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
