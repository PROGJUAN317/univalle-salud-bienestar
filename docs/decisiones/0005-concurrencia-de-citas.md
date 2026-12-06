# 0005. Concurrencia de citas: restricción de exclusión en PostgreSQL

**Problema.** Validar el horario solo en el servicio no basta: dos peticiones simultáneas pueden leer que está libre y guardar ambas.

**Decisión.** El servicio comprueba si hay cruces antes de insertar y muestra un mensaje claro; esa regla se prueba sin base de datos. La restricción de exclusión `citas_sin_cruce`, habilitada por `btree_gist`, es la garantía final ante reservas simultáneas. Si PostgreSQL la viola con el código `23P01`, el servicio devuelve el mismo mensaje: "El profesional ya tiene una cita en ese horario. Elige otro horario."

**Beneficio.** La garantía no depende de que cada parte del código recuerde validar, funciona con varias instancias del servidor y se comprobó con la prueba de concurrencia.

**Costos y limitaciones.** Requiere la extensión `btree_gist`; la regla vive en la base de datos y cambiarla requiere una migración. El repositorio debe traducir el error `23P01` a `ConflictoDeHorario`. La segunda transacción espera a que termine la primera antes de fallar.

**Alternativas descartadas.**

- **Índice único parcial sobre `(profesional_id, inicio)` para citas activas.** Beneficio: es más simple y no requiere una extensión. Costo: solo funciona porque las citas empiezan en punto y duran una hora; no detectaría solapes si cambia la duración.
- **`SELECT ... FOR UPDATE` antes de insertar.** Beneficio: bloquea filas existentes. Costo: no bloquea el hueco de una cita que aún no existe; para evitar la doble reserva de un horario libre habría que bloquear al profesional completo.
- **Bloqueo en el servicio, en memoria o mediante una cola.** Beneficio: serializa reservas dentro de una instancia. Costo: no funciona con más de una instancia y el bloqueo en memoria se pierde al reiniciar.
