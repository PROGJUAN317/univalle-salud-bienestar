# Riesgos de diseño, calidad y entrega

> **Estado: vigente.** Registro de los riesgos del proyecto, su prioridad y las medidas aplicadas.
> Se actualiza en cada Pull Request que cambie un riesgo o su mitigación. Las decisiones técnicas
> asociadas, con su beneficio y costo, están en [`docs/decisiones/`](./decisiones/).

| # | Riesgo | Probabilidad | Impacto | Prioridad |
|---|---|---|---|---|
| R1 | Dos personas reservan el mismo horario o el último cupo **al mismo tiempo** y ambas pasan la validación | Media | Alto | **1** |
| R2 | La base (Neon) o el servicio (Render) están "dormidos" durante la sustentación y la primera petición tarda o falla | Alta | Medio | 2 |
| R3 | Se filtran datos personales o credenciales en el repositorio, los registros o al entregar una contraseña temporal | Baja | Alto | 3 |
| R4 | Una inyección de scripts podría ejecutar código y leer el token JWT almacenado en el navegador | Media | Alto | 4 |
| R5 | El registro confirma que existe una cuenta con alguno de los dos datos | Media | Medio | 5 |
| R6 | Los límites de login y cambio de contraseña usan contadores en memoria y no se comparten entre instancias | Media | Medio | 6 |
| R7 | Un JWT anterior al cambio de contraseña permanece válido hasta expirar | Media | Alto | 7 |
| R8 | Una IP puede crear muchas cuentas válidas porque los registros exitosos no consumen el límite | Media | Medio | 8 |
| R9 | Dos administradores se quitan el acceso **al mismo tiempo** y el sistema queda sin administradores activos | Baja | Alto | 9 |
| R10 | Se desactiva o cambia de rol a un profesional que tiene citas futuras, y esas citas quedan sin atender | Media | Medio | 10 |
| R11 | La bitácora expone datos personales, se altera para ocultar un cambio o no está disponible y detiene operaciones | Baja | Alto | 11 |

## Decisión para el riesgo prioritario (R1)

**Problema.** Validar la regla solo en el código no basta: dos peticiones simultáneas pueden leer "horario libre" y guardar ambas.

**Decisión.** El servicio comprueba los cruces antes de insertar y la restricción de exclusión
`citas_sin_cruce` garantiza en PostgreSQL que dos reservas simultáneas no ocupen el mismo horario.
El repositorio traduce los errores `23P01` y `40P01` a `ConflictoDeHorario`. La [decisión 0013](./decisiones/0013-concurrencia-de-citas.md)
documenta esta medida; la [prueba de concurrencia](../backend/tests/integration/citas-concurrencia.test.js)
aporta evidencia de que la base rechaza las reservas duplicadas.

**Beneficio.** Aun con peticiones simultáneas, la base impide el conflicto.

**Costos y limitaciones.** Se depende de funciones específicas de PostgreSQL (hay que confirmar que Neon
permita la extensión `btree_gist`); el error de la base debe traducirse a un mensaje comprensible;
la migración es más compleja de explicar.

### Parte de cupos de eventos

**Problema.** Si dos personas piden el último cupo a la vez, ambas cuentan "19 de 20" y las dos
entran. Si una persona envía dos veces la misma inscripción, las dos peticiones ven que no tiene
ninguna activa.

**Decisión.** El servicio `inscribirse` bloquea la fila del evento con `SELECT ... FOR UPDATE` antes
de contar los cupos, así que una segunda inscripción al mismo evento espera, vuelve a contar y se
rechaza (regla 3). Para la regla 4, la comprobación previa da el mensaje claro y el índice único
parcial `inscripciones_activa_unica` es la garantía; su error `23505` se responde con el mismo
mensaje. La [decisión 0015](./decisiones/0015-concurrencia-de-cupos.md) compara las alternativas y la
[prueba de concurrencia](../backend/tests/integration/inscripciones-concurrencia.test.js) lanza
inscripciones simultáneas en conexiones distintas, con una espera que fuerza el cruce: entra una sola.
Otra prueba de la misma suite quita el bloqueo y comprueba que entonces sí hay sobrecupo.

**Beneficio.** Ni el cupo ni la inscripción única se pueden superar con peticiones simultáneas, aun
con varias instancias del servidor, y sin extensiones ni columnas nuevas.

**Costos y limitaciones.** Las inscripciones a un mismo evento se atienden de una en una mientras
dura la transacción; toda operación futura que cambie las inscripciones activas debe bloquear
también el evento.

## Notas de los demás riesgos

- **R2:** abrir `/api/salud` unos minutos antes de presentar; plan B con `docker compose up`.
- **R3:** `.env` en `.gitignore`, `.env.example` sin valores, registros con campos sensibles ocultos (pino `redact`) y datos de ejemplo ficticios. La contraseña temporal de un profesional viaja una sola vez en la respuesta de creación con `Cache-Control: no-store`; el administrador debe entregarla por un canal seguro. No hay recuperación por correo; ver [ADR 0012](./decisiones/0012-creacion-de-profesionales-con-contrasena-temporal.md).
- **R4:** el frontend React/Vite carga JavaScript externo desde el mismo origen. `script-src 'self'`,
  sin `'unsafe-inline'` ni `'unsafe-eval'`, reduce la posibilidad de ejecutar JavaScript inyectado.
  El token JWT se guarda en `sessionStorage` (no en `localStorage`) y se adjunta a las solicitudes
  autenticadas; si un atacante logra ejecutar código en la página, la inyección puede leer ese
  almacenamiento, aunque una CSP estricta bloquea buena parte de los vectores de ejecución.
  `script-src-attr 'none'` impide manejadores HTML inline y está protegido por una prueba que lee
  `Content-Security-Policy` de la respuesta HTTP. El pendiente sigue siendo endurecer `style-src`
  y `font-src`: de momento conservan `'unsafe-inline'`, cdnjs y Google Fonts hasta retirar esos
  recursos. Ver [ADR 0016](./decisiones/0016-csp-estricta-para-scripts.md).
- **R5:** el registro distingue una cuenta existente (409) de una creación exitosa (201); diez respuestas fallidas por IP en quince minutos limitan la velocidad de enumeración. Los 400 y 409 cuentan; los éxitos 201 no.
- **R6:** los contadores de intentos de login y cambio de contraseña están en memoria, se reinician con el servidor y no se comparten entre instancias. Para esta escala se acepta esa limitación; si se ejecutan varias instancias o se requiere persistencia, reemplazar el almacén por uno compartido y con expiración antes de escalar.
- **R7:** cambiar la contraseña no revoca los JWT ya emitidos; siguen aceptándose hasta que venza su expiración de ocho horas. Se acepta esta ventana para evitar otra migración en este PR. La alternativa de guardar la fecha del último cambio y rechazar tokens anteriores se registra en el [ADR 0010](./decisiones/0010-cambio-obligatorio-de-contrasena.md); requiere una migración nueva.
- **R8:** al ignorar éxitos, una IP puede automatizar muchas altas válidas. El registro exige correo institucional, unicidad de documento y correo, y siempre crea pacientes: no permite elevar el rol desde la petición. Se acepta para la escala y las demostraciones de este alcance; verificación de correo o CAPTCHA queda para una necesidad de producción.
- **R9:** cada cambio de rol o estado bloquea con `SELECT ... FOR UPDATE` a la persona y a todos los
  administradores activos antes de contar cuántos quedan. El segundo cambio espera, vuelve a contar y
  recibe 409. La [prueba](../backend/tests/integration/usuarios-administracion.test.js) cruza dos
  cambios simultáneos y demuestra que, sin el bloqueo, el sistema sí queda sin administradores. No
  cubre cambios hechos con SQL directo. Ver [ADR 0018](./decisiones/0018-administracion-de-usuarios.md).
- **R10:** el profesional deja de aparecer para agendar, pero sus citas futuras siguen activas. El
  administrador debe cancelarlas o reprogramarlas. Cancelarlas automáticamente queda pendiente,
  porque exige un motivo y avisar a cada paciente.
- **R11:** `registrar` solo acepta una lista cerrada de campos, sin datos personales ni el motivo de las
  citas, y un trigger rechaza modificar o borrar registros. Como se escribe en la misma transacción,
  sin la migración 006 fallan el registro de cuentas, la creación de profesionales y los cambios de rol
  o estado: hay que aplicarla **antes** de desplegar. Quien tenga `DATABASE_URL` puede quitar el
  trigger. Ver [ADR 0019](./decisiones/0019-bitacora-y-metricas.md).
- **R3, búsqueda por documento:** el número viaja en la URL, así que los registros de la aplicación
  guardan solo la ruta, sin la consulta. Un proxy o el proveedor de alojamiento podrían registrar la
  URL completa en sus propios registros.

## Riesgo residual: acceso a la base de datos

Quien tenga la cadena `DATABASE_URL` de Neon puede modificar directamente toda la base de datos,
con o sin el script de creación del primer administrador. El script no reemplaza los controles de
acceso a Neon ni impide que alguien con esas credenciales escriba SQL directamente.

Controles aplicados para reducir errores durante la creación inicial:

1. La creación se realiza con un script manual de una sola vez; no hay una ruta HTTP para crear
   administradores.
2. Los datos se leen de variables de entorno, no se incorporan al código ni se imprimen.
3. El script se niega a crear otro administrador si ya existe uno, incluso si está inactivo, y usa
   un bloqueo transaccional para serializar ejecuciones simultáneas.
4. La cuenta nueva queda con `debe_cambiar_contrasena = true`; las rutas de negocio la bloquean
   hasta que cambie la contraseña.
5. El registro público fuerza el rol `paciente`, aunque el cuerpo solicite otro rol; lo comprueba
   la [prueba del registro público](../backend/tests/integration/auth.test.js).

Después de usar el script, se deben borrar las variables `PRIMER_ADMIN_*` del `.env`. Estos
controles reducen errores de operación, pero no protegen la base si se filtra la cadena de conexión.
