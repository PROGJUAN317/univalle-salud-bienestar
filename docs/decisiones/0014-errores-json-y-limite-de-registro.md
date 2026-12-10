# 0014. Errores de JSON y límite de registro

## Contexto

El analizador JSON de Express puede rechazar cuerpos mal formados o demasiado grandes. Si esos
errores se tratan como fallos internos, la respuesta no distingue un problema corregible del cliente
y puede confundir a quien consume la API. Además, el límite anterior de cinco registros por IP
contaba también los éxitos y podía bloquear una demostración compartida por varias personas.

## Decisión

### Errores del cuerpo JSON

Traducir los errores conocidos del analizador de Express en el manejador global:

- `entity.parse.failed` responde 400 `JSON_INVALIDO`.
- `entity.too.large` responde 413 `CUERPO_DEMASIADO_GRANDE`.

Las respuestas usan mensajes genéricos, no incluyen el cuerpo enviado y estos errores no registran
su contenido. Los errores desconocidos conservan el 500 genérico.

**Beneficio.** El cliente recibe un estado y una indicación adecuados para corregir formato o tamaño,
sin exponer el cuerpo de la petición.

**Costo.** El contrato de error debe mantenerse sincronizado con los tipos de error que emite el
analizador de Express.

**Alternativa no elegida: responder 500 para cualquier error del analizador.**

**Beneficio.** No requiere clasificar tipos de error del parser.

**Costo.** Informa incorrectamente que el problema es del servidor, dificulta que el cliente corrija
su petición y puede ocultar la diferencia entre formato inválido y cuerpo demasiado grande.

### Límite del registro

Permitir diez fallos por IP cada quince minutos y configurar `skipSuccessfulRequests`. Las respuestas
400 por validación y 409 por cuenta existente cuentan como fallidas; los 201 exitosos no consumen el
límite. El bloqueo 429 incluye `Retry-After`. Esto conserva fricción para intentos de enumeración,
sin bloquear varias altas exitosas en una red compartida.

**Beneficio.** Las demostraciones y altas válidas de varias personas bajo una IP no agotan el límite;
los intentos fallidos de descubrir cuentas siguen limitados.

**Costo.** Una IP puede automatizar muchas altas que sean válidas. El registro restringe el correo al
dominio institucional, exige identidad única y siempre asigna el rol `paciente`; se acepta este
riesgo para la escala del proyecto. Verificación de correo o CAPTCHA queda fuera de este alcance.

## Alternativa no elegida: contar todas las solicitudes de registro

Mantener un límite menor que cuente éxitos y fallos por igual.

**Beneficio.** También limita directamente la cantidad de cuentas que una IP puede crear en el
periodo.

**Costo.** Personas distintas que comparten la red de una institución o de una demostración agotan
el límite entre todas, incluso cuando sus registros son válidos.
