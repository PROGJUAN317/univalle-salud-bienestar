# 0006. Login, JWT y límites de intentos

## Decisión: limitar intentos por identidad e IP

El login cuenta solo respuestas fallidas, durante una ventana de 15 minutos, con dos límites:

- Máximo 5 fallos por combinación de IP, tipo de documento y número de documento normalizados.
- Máximo 30 fallos por IP, aunque cambie la identidad enviada.
- Las respuestas exitosas no consumen el cupo. Una vez alcanzado un límite, también se bloquean
  intentos con la contraseña correcta hasta que se libere el contador.

Los valores predeterminados viven en `createApp` y se pueden sustituir por medio de la dependencia
`authRateLimits` (claves `ventanaMs`, `porIdentidad` y `porIp`), para que cada prueba use límites
pequeños y una instancia nueva de la aplicación.

**Beneficio.** Cinco fallos contienen la prueba repetida contra una cuenta y treinta fallos limitan
la rotación de documentos. El segundo umbral es más amplio para que errores de varias personas en
una IP compartida, como la red del campus, no agoten tan rápido el límite global.

**Costo.** La IP compartida todavía puede alcanzar el máximo de 30 fallos y bloquear temporalmente
a otras personas que salen por esa misma dirección.

**Alternativa: limitar solo por IP.**

**Beneficio.** Configuración simple y una cota por dirección.

**Costo.** Una IP compartida podría bloquear el login de muchas personas con pocos intentos.

**Alternativa: limitar solo por identidad.**

**Beneficio.** Los intentos de una persona no consumen el cupo de otras.

**Costo.** Un atacante podría rotar documentos y probar indefinidamente desde la misma IP.

## Decisión: no confiar en proxies salvo configuración explícita

`TRUST_PROXY_HOPS` indica la cantidad de saltos de proxy confiables y vale `0` por defecto. Con cero,
Express ignora `X-Forwarded-For` y usa la dirección de la conexión; en producción solo se debe
configurar un número positivo cuando la aplicación esté detrás de esos proxies controlados y no sea
accesible evitando esa cadena confiable.

**Beneficio.** Un cliente no puede cambiar la IP de los limitadores falsificando `X-Forwarded-For`
cuando no se ha configurado un proxy confiable.

**Costo.** Detrás de un proxy sin configurar, muchas personas pueden compartir la IP que ve Express.
En una plataforma administrada se debe determinar la cantidad real de saltos confiables y restringir
el acceso directo a la aplicación.

**Alternativa: confiar siempre en un proxy.**

**Beneficio.** La aplicación puede usar directamente la IP reenviada por la plataforma.

**Costo.** Si el proxy no elimina o controla los encabezados reenviados, un cliente podría falsificar
su IP y evadir los límites.

## Decisión: JWT mínimo de ocho horas

El login firma con HS256 y el secreto de configuración. El payload incluye el id solo como `sub`;
JWT agrega sus claims estándar de emisión y expiración. El login responde 200 con `{ "token": "..." }`
y `Cache-Control: no-store`; no incluye perfil, rol ni hash. El token no se debe almacenar en cachés
HTTP.

**Beneficio.** Se reduce la información expuesta y la duración limita el tiempo de uso de un token
filtrado. Las operaciones futuras consultarán al usuario en la base para comprobar su estado y rol
vigentes.

**Costo.** La persona debe iniciar sesión nuevamente al expirar el token; el servidor necesita el
secreto para firmar y verificar.

**Alternativa: devolver también el perfil o usar una sesión más larga.**

**Beneficio.** La interfaz tendría datos disponibles inmediatamente y pediría menos inicios de
sesión.

**Costo.** La respuesta expondría más datos o prolongaría el efecto de un token robado.
