# 0016. CSP parcial estricta para scripts

## Contexto

El frontend React y Vite compilado sirve scripts JavaScript externos desde `/assets` del mismo
origen. La política actual heredada del sitio antiguo permitía `script-src 'unsafe-inline'`,
cdnjs, jQuery y otros recursos externos. Esa excepción no era necesaria para el frontend actual,
pero ampliaba el impacto de una posible inyección de scripts.

El token de sesión se guarda en `sessionStorage`, por lo que no debe mantenerse disponible para
código externo o JavaScript ejecutado como parte de una página comprometida. Una CSP estricta
reduce ese riesgo, aunque no sustituye la validación del backend ni protege contra una pérdida
del token por otros canales.

## Decisión

Se configura:

- `script-src 'self'`, sin `'unsafe-inline'`, `'unsafe-eval'` ni dominios externos.
- `script-src-attr 'none'`.
- `img-src 'self' data:`, quitando `https://images.unsplash.com`.
- Sin cambios en `style-src` ni `font-src`.

El hecho de que `script-src-attr 'none'` ya llegaba por los valores predeterminados de Helmet no
era suficiente: ahora queda fijado explícitamente en el código y una prueba Supertest lee la
cabecera de la respuesta HTTP para impedir que el valor desaparezca o se afloje.

## Beneficio

Los scripts compilados por Vite continúan cargando desde el mismo origen. Se bloquean scripts
inline, atributos de manejo HTML como `onclick="..."`, `unsafe-eval` y scripts cargados desde
cdnjs, jQuery u otros dominios. Esto reduce la superficie disponible para una inyección de
JavaScript que pudiera leer el JWT de `sessionStorage`.

## Costo

Se agrega una restricción: cualquier script nuevo debe ser externo y cargar desde el mismo origen.
Cualquier script inline nuevo hará que la aplicación deje de ejecutarse hasta transformarlo en un módulo
externo. La protección es parcial: `style-src` y `font-src` mantienen recursos temporales y
Google Fonts, y una vulnerabilidad aplicada directamente en el backend o en un archivo propio
`'self'` no queda bloqueada solo por esta política.

## Alternativa no elegida: nonce por petición

Permitir scripts inline con un nonce generado por petición y agregar el mismo nonce a las etiquetas.

**Beneficio.** Permite deliberadamente scripts inline legítimos sin abrir la política a cualquier
contenido.

**Costo.** Requiere generar el nonce por respuesta, compartirlo con plantillas o el HTML generado
y evitar que se reutilice o se envíe a terceros. El frontend actual usa módulos externos y no
necesita nonce, por lo que introduciría complejidad innecesaria.

## Alternativa no elegida: conservar 'unsafe-inline'

Mantener el permiso de scripts inline junto con scripts externos.

**Beneficio.** Requiere menos cambios inmediatos y permite HTML o scripts heredados sin modificar.

**Costo.** Mantiene una vía principal de ejecución para código HTML inyectado y reduce la protección
del token guardado en `sessionStorage`. No corresponde al objetivo de script-src estricto para esta
aplicación.
