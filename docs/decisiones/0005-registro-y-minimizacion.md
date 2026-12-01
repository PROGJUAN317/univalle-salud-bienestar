# 0005. Contrato del registro y minimización de datos

## Decisión: no solicitar ni almacenar teléfono

El registro no acepta el campo `telefono` en su esquema ni lo envía al repositorio. Los campos
desconocidos se descartan. No se agrega una migración para teléfonos.

**Beneficio.** Se respeta la minimización de datos aprobada y no se recopila información personal
que no sea necesaria para el alcance actual.

**Costo.** La aplicación no puede usar el teléfono como canal de contacto.

**Alternativa.** Solicitar y persistir el teléfono en una migración nueva.

**Beneficio de la alternativa.** Habría un dato de contacto adicional para futuras comunicaciones.

**Costo de la alternativa.** Se recopilaría más información personal, se ampliaría el esquema y se
deberían definir su necesidad, protección y uso.

## Decisión: conflicto de registro no discriminante

Si el documento o el correo ya existen, la API responde siempre con HTTP 409, código
`CUENTA_EXISTENTE` y el mismo mensaje: “Ya existe una cuenta con el documento o el correo
ingresados. Si ya te registraste, inicia sesión.” La respuesta no indica cuál dato coincidió.
La restricción única de PostgreSQL es la garantía final; los errores `23505` del `INSERT` se
traducen al mismo conflicto.

**Beneficio.** La persona recibe una explicación útil y ambos tipos de duplicado tienen un contrato
idéntico, incluso ante registros simultáneos.

**Costo.** La respuesta confirma que existe una cuenta asociada con alguno de los datos enviados.

**Alternativa.** Usar un mensaje genérico para cualquier conflicto.

**Beneficio de la alternativa.** Reduce la información que se revela sobre las cuentas existentes.

**Costo de la alternativa.** La persona no sabe por qué no pudo registrarse y puede requerir más
soporte.

## Decisión: respuesta mínima al crear una cuenta

El registro responde HTTP 201 con `{ "mensaje": "Cuenta creada. Ahora puedes iniciar sesión." }`.
No devuelve datos del formulario, id, rol, hash, token, cookie ni cabecera `Location`; tampoco inicia
sesión automáticamente.

**Beneficio.** Se limita la exposición de datos y se mantiene explícito el paso de inicio de sesión.

**Costo.** El cliente debe iniciar sesión después y no recibe un perfil para actualizar su interfaz.

**Alternativa.** Devolver un perfil público o iniciar una sesión al registrar.

**Beneficio de la alternativa.** Simplifica la transición de la interfaz tras crear la cuenta.

**Costo de la alternativa.** Expone más información o combina registro y autenticación en un solo
paso, aumentando el alcance y las responsabilidades de seguridad del endpoint.
