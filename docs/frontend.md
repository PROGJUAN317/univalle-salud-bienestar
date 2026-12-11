# Contrato de autenticación del frontend

El cliente HTTP usa JSON y agrega el prefijo `/api` a las rutas. El servidor es la autoridad: la
validación del navegador replica sus reglas para ayudar a corregir el formulario, pero la interfaz
siempre conserva y muestra el mensaje devuelto por el servidor.

## Registro

`POST /api/auth/registro` recibe:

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

Reglas del esquema:

- `tipo_documento`: `CC`, `TI`, `CE` o `PA`.
- `numero_documento`: entre 4 y 20 caracteres ASCII alfanuméricos, sin espacios ni símbolos.
- `nombre_completo`: texto no vacío después de quitar espacios al principio y al final.
- `correo`: dirección con formato válido que termine en `@correounivalle.edu.co`, sin espacios.
- `fecha_nacimiento`: fecha existente con formato `AAAA-MM-DD`; no puede ser posterior al día actual
  de Bogotá.
- `vinculo`: `estudiante` o `trabajador`.
- `contrasena`: mínimo 8 caracteres, al menos una letra Unicode y un número.

La pantalla también solicita confirmar el correo y la contraseña. Son controles locales: se comparan
antes del envío y no forman parte del cuerpo de la petición. El formulario no solicita teléfono.

Respuestas consumidas por el frontend:

- **201**: `{ "mensaje": "..." }`. El registro no inicia sesión ni devuelve un token. La interfaz
  muestra el mensaje y pasa a Login.
- **400**: `{ "error": { "codigo", "mensaje", "detalles": [{ "campo", "mensaje" }] } }`.
  Cada detalle se muestra junto a su campo y recibe el foco el primer campo inválido.
- **409**: se muestra el mensaje general del servidor tal cual. No se intenta determinar si coincidió
  el documento o el correo.
- **429**: se muestra el mensaje del servidor y se usa `Retry-After`, en segundos, para deshabilitar
  el envío y mostrar la cuenta regresiva.

## Login

`POST /api/auth/login` recibe:

```json
{
  "tipo_documento": "CC",
  "numero_documento": "12345678",
  "contrasena": "ClaveSegura9"
}
```

El tipo y formato del documento siguen las mismas reglas que en el registro. La contraseña solo debe
contener al menos un carácter; no se exige en el login la política de contraseña usada al registrarse.

- **200**: `{ "token": "..." }`. El cliente conserva el token en `sessionStorage` y luego solicita
  `GET /api/auth/yo` para cargar el perfil y el rol informado por el servidor.
- **400**: los detalles del error se muestran en sus campos.
- **401**: se muestra el mensaje del servidor. Para credenciales inválidas, el mensaje contractual
  es `Documento o contraseña incorrectos.`.
- **429**: se muestra el mensaje del servidor y se usa `Retry-After`, en segundos, para controlar la
  cuenta regresiva.

## Perfil y estado de sesión

El menú usa `usuario.rol` obtenido de `/api/auth/yo`, nunca el rol del token. Si falta o es
desconocido, la interfaz falla cerrada y muestra únicamente una alerta y «Cerrar sesión», sin menú
ni contenido. Ante errores de `/yo` que no sean de sesión conserva la sesión y ofrece «Reintentar»
y «Cerrar sesión»; `SESION_EXPIRADA` y `SESION_NO_VALIDA` llevan al Login con «Tu sesión terminó.
Ingresa de nuevo.». Si una ruta protegida responde `403 CAMBIO_CONTRASENA_REQUERIDO`, el cliente
conserva la sesión y marca el perfil como bloqueado por cambio obligatorio: la aplicación fuerza
Perfil, limita el menú a esa pantalla y muestra el aviso de cambio de contraseña. No se muestra el
mensaje del `403` como error de la pantalla anterior ni se vuelve a solicitar `/yo`. Al cambiar la
contraseña correctamente, se quita el bloqueo y vuelve a habilitarse la navegación. Perfil muestra
los ocho campos de `/yo`, todos de solo lectura. El esquema detallado está documentado en
[autenticacion.md](./autenticacion.md).

En `PATCH /api/auth/contrasena`, los errores `400` conservan la sesión y muestran el mensaje del
servidor. `CONTRASENA_ACTUAL_INCORRECTA` se presenta en la alerta general de Perfil; los errores
`DATOS_INVALIDOS` con detalles para `contrasena_nueva` también se muestran junto a ese campo.

## Formato de errores

Las respuestas de error siguen esta forma:

```json
{
  "error": {
    "codigo": "CODIGO_DEL_ERROR",
    "mensaje": "Mensaje para la persona usuaria.",
    "detalles": [{ "campo": "correo", "mensaje": "Mensaje para ese campo." }]
  }
}
```

`detalles` puede omitirse. `Retry-After` se interpreta únicamente para respuestas `429`; el cliente
acepta el valor en segundos y la fecha HTTP estándar, convirtiendo esta última a segundos restantes.

## Consulta de eventos

El modo de comunidad de `frontend/src/pages/eventos/Events.tsx` obtiene la lista con
`api.get("/eventos")`. Usa los tipos `Evento` y `EventosRespuesta` de `frontend/src/lib/types.ts`;
los campos de la respuesta pertenecen al contrato del backend, no a los antiguos datos de ejemplo.
La fecha se presenta con la zona `America/Bogota`; si la descripción es `null`, se indica
«Descripción no disponible». También se muestran los cupos ocupados y restantes y el estado
cancelado mediante texto.

La pantalla consulta la lista y no solicita por separado `GET /api/eventos/:id`: no hay una vista de
detalle independiente en esta entrega. Las inscripciones tampoco están conectadas; el botón queda
deshabilitado hasta que se implemente ese flujo. La gestión administrativa conserva sus datos de
ejemplo y el aviso correspondiente.

# Aviso de datos de ejemplo

Toda pantalla que muestre datos ficticios o escritos directamente en el código debe incluir el aviso
**«Vista previa con datos de ejemplo»**. El aviso evita que la persona usuaria confunda una demostración
con información real del servicio. Se reutiliza el componente `AvisoVistaPrevia` de
`frontend/src/components/AvisoVistaPrevia.tsx`.

El aviso se mantiene mientras la pantalla muestre datos de ejemplo, incluso si combina esos datos con
información real, como el perfil devuelto por `GET /api/auth/yo`. Se quita únicamente cuando el contenido
ficticio de esa pantalla se haya reemplazado por datos obtenidos de la fuente real correspondiente.
No se muestra en Login ni Registro.

# Requisitos y comandos del frontend

## Requisitos previos

Para trabajar con el frontend se requiere:

- Node.js versión 20 o superior (`>=20`).
- npm, incluido con Node.js.

## Instalación de dependencias

Desde la carpeta `frontend`, ejecutar:

```bash
npm install
```

## Ejecución en desarrollo

Para iniciar el servidor de desarrollo:

```bash
npm run dev
```

## Verificación de tipos

Para comprobar los tipos de TypeScript:

```bash
npm run typecheck
```

## Ejecución de pruebas

Para ejecutar las pruebas automatizadas con Vitest:

```bash
npm test
```

La prueba `src/recursos-locales.test.ts` comprueba que los archivos `src/index.css` e `index.html` no contengan referencias a direcciones HTTP o HTTPS externas. Esta verificación ayuda a prevenir la carga de recursos desde dominios externos.

## Compilación para producción

Para generar la versión de producción:

```bash
npm run build
```

---

# Fuentes tipográficas

El frontend utiliza las fuentes **Poppins** para los títulos y **Lato** para los textos.

Ambas fuentes se incorporan mediante dependencias locales de Fontsource. Sus archivos se sirven desde el propio proyecto, sin depender de solicitudes a Google Fonts ni a otros dominios externos.

Esta configuración permite mantener una identidad tipográfica consistente y facilita el cumplimiento de una política de seguridad de contenido (CSP) que permita recursos del mismo origen mediante `'self'`.