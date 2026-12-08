# 0015. Concurrencia de cupos: bloqueo de la fila del evento e índice único

**Problema.** Validar las reglas 3 (cupos) y 4 (inscripción única) solo en el servicio no basta. Si dos personas piden el último cupo al mismo tiempo, ambas cuentan "19 de 20", ambas pasan la validación y el evento queda con más inscritos que cupos. Lo mismo pasa si una persona envía dos veces la misma inscripción: las dos peticiones ven que no tiene ninguna activa.

**Decisión.** Se usan dos medidas, una por regla:

- **Regla 3 (cupos): bloqueo de la fila del evento.** El servicio `inscribirse` abre una transacción y lee el evento con `SELECT ... FOR UPDATE` (`bloquearPorId`) antes de contar las inscripciones activas. Una segunda inscripción al mismo evento espera a que termine la primera, vuelve a contar y se rechaza con "Este evento ya no tiene cupos disponibles." Ese bloqueo es la garantía de la regla 3.
- **Regla 4 (inscripción única): comprobación previa e índice único parcial.** El servicio busca una inscripción activa de la persona y, si existe, responde "Ya tienes una inscripción activa en este evento." El índice `inscripciones_activa_unica` sobre `(evento_id, usuario_id)` donde `estado = 'activa'` es la garantía final: si la base lo viola con el código `23505`, el repositorio lanza `InscripcionDuplicada` y el servicio devuelve el mismo mensaje.

**Beneficio.** No se puede superar el cupo ni duplicar una inscripción, aunque las peticiones lleguen a la vez o haya varias instancias del servidor, porque las dos garantías viven en PostgreSQL. No requiere extensiones ni columnas nuevas. La [prueba de concurrencia](../../backend/tests/integration/inscripciones-concurrencia.test.js) lo demuestra con inscripciones simultáneas en conexiones distintas. Para que las dos transacciones se crucen siempre, la prueba hace que el repositorio espere 200 ms antes de insertar: la segunda inscripción cuenta los cupos mientras la primera aún no ha insertado. Una segunda prueba, dentro de la misma suite, reemplaza `bloquearPorId` por `buscarPorId` y comprueba que con ese mismo cruce entran dos personas en un evento de un cupo: es el sobrecupo que el bloqueo evita, y demuestra que la prueba detecta el problema.

**Costos y limitaciones.**

- Las inscripciones a un **mismo** evento se atienden de una en una: mientras una transacción tiene el evento bloqueado, las demás esperan. Con la escala de este proyecto (eventos de decenas de cupos) la espera es de milisegundos; las inscripciones a eventos distintos no se bloquean entre sí.
- El bloqueo solo funciona dentro de una transacción. Quien escriba otra operación que cambie las inscripciones activas de un evento debe bloquearlo también.
- El error `23505` debe traducirse a un mensaje comprensible, y el servicio necesita las dos defensas de la regla 4 para dar un mensaje claro y a la vez tener la garantía.
- La espera de 200 ms de la prueba de concurrencia suma unos 0,2 a 0,4 s por caso (las inscripciones con bloqueo esperan una detrás de otra); cada uno de los tres casos tarda alrededor de 1,5 s contra Neon. Es un costo solo de la suite: la aplicación no espera.

**Alternativas descartadas.**

- **Solo el índice único.** Beneficio: ya existe y garantiza la regla 4 sin código adicional. Costo: un índice no puede contar filas, así que no sirve para la regla 3.
- **Contador de cupos ocupados en la tabla `eventos`** (`UPDATE eventos SET ocupados = ocupados + 1 WHERE id = $1 AND ocupados < cupos`). Beneficio: una sola sentencia atómica y sin conteo. Costo: el dato queda duplicado y puede desincronizarse de las inscripciones reales; cancelar debe restar en la misma transacción, y requiere una migración nueva.
- **Nivel de aislamiento `SERIALIZABLE`.** Beneficio: PostgreSQL detecta solo el conflicto, sin bloqueos explícitos. Costo: la transacción perdedora falla con `40001` y hay que reintentarla en el servicio; es más difícil de probar y de explicar.
- **Bloqueo en el servicio, en memoria o mediante una cola.** Beneficio: serializa las inscripciones dentro de una instancia. Costo: no funciona con más de una instancia y se pierde al reiniciar.
