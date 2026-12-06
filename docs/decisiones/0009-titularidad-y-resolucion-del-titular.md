# 0009. Titularidad y resolución explícita del titular

## Contexto

El permiso general de un rol no determina por sí solo si la persona puede acceder a una cita o
inscripción concreta. Además, PostgreSQL puede devolver los `BIGINT` como texto, mientras que los
IDs usados en otros contextos pueden ser números. Compararlos directamente con `===` puede denegar
una coincidencia válida.

## Decisión

La autorización de una operación sobre datos se aplica en dos capas: `puede(rol, accion)` valida
el permiso general y `puedeSobre(usuario, accion, recurso)` valida la titularidad. Los recursos
usan estos contratos mínimos:

- Cita: `{ paciente_id, profesional_usuario_id }`.
- Inscripción: `{ usuario_id }`.

`mismoId` compara IDs convirtiéndolos a texto, pero devuelve `false` si cualquiera es `null` o
`undefined`. Las acciones sobre citas permiten al titular o al profesional asignado; el
cronograma corresponde al profesional asignado; las acciones de inscripciones corresponden al
titular. Un administrador puede actuar sobre cualquier recurso para una acción permitida, sin
convertirse en su titular.

`resolverTitular(usuario, titularSolicitadoId)` usa `undefined` únicamente para indicar que no se
solicitó otro titular. Primero exige un ID autenticado válido; después valida cualquier ID
solicitado y solo entonces decide si la representación está permitida. Los IDs aceptados son
números enteros positivos o cadenas que cumplen `/^[1-9]\d*$/`. Un valor inválido, incluido `null`,
produce 400 `TITULAR_INVALIDO` antes de comprobar el rol. Un titular ajeno solo se permite al
administrador y queda marcado con origen `administrativa`; si se omite o coincide con el propio,
el origen es `autogestion`.

La resolución no consulta la base de datos ni comprueba existencia o estado activo. Esa validación
es responsabilidad del servicio que ejecuta la operación. Si un recurso existe, pero pertenece a
otra persona, la respuesta debe ser 404 igual que para un recurso inexistente, para no revelar su
existencia.

La regla `validarNoAutoAsignacion` usa `mismoId` para impedir que el titular sea también el usuario
profesional asignado.

**Beneficio.** El ID titular no se acepta implícitamente desde el cuerpo de una petición: el
servicio utiliza el resultado de `resolverTitular`, lo cual reduce la posibilidad de suplantación.
La normalización evita errores silenciosos por diferencias entre IDs numéricos y textuales, y la
respuesta 404 evita filtrar información de recursos ajenos.

**Costo.** Los servicios deben construir los recursos con los nombres acordados, aplicar ambas
capas y comprobar existencia/estado por separado. Los clientes deben omitir el campo para
autogestión; no deben enviar `null` como sustituto de un campo omitido.

## Alternativa: tratar `null` como campo omitido

Otra opción sería interpretar tanto `undefined` como `null` como ausencia de titular solicitado.

**Beneficio.** Simplifica clientes que siempre serializan la propiedad aunque no tengan un valor.

**Costo.** Oculta una entrada explícitamente inválida y convierte errores de construcción del
cuerpo en autogestión. En una operación administrativa también podría borrar accidentalmente la
intención de representar a otra persona. Por eso se reserva la ausencia para `undefined` y se
rechaza `null` con 400.
