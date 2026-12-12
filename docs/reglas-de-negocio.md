# Reglas de negocio

Tomadas de la propuesta aceptada. Cada regla se prueba con un caso válido, uno de rechazo y uno límite.
Las reglas viven en `backend/src/services/` como funciones puras, con sus pruebas en `backend/tests/unit/`.

## Regla 1. Un profesional no puede tener dos citas activas que se crucen

| Caso | Situación | Resultado esperado |
|---|---|---|
| Rechazo | El profesional tiene cita de 8:00 a 9:00 y se intenta otra de 8:30 a 9:30 | Rechazada: "El profesional ya tiene una cita en ese horario. Elige otro horario." |
| Límite | Con la cita de 8:00 a 9:00, se agenda otra de 9:00 a 10:00 | Aceptada: una cita que empieza cuando termina la otra no se cruza |
| Válido | La cita de 8:00 a 9:00 está cancelada y se agenda otra en ese horario | Aceptada: las citas canceladas no ocupan horario |
| Reprogramación | Se excluye la cita que se está reprogramando, pero existe otra cita en el nuevo horario | Rechazada |

## Regla 2. La hora de fin debe ser posterior a la de inicio

| Caso | Situación | Resultado esperado |
|---|---|---|
| Rechazo | Inicio 10:00, fin 9:00 | Rechazada: "La hora de fin debe ser posterior a la hora de inicio." |
| Límite | Inicio 10:00, fin 10:00 | Rechazada: la cita no puede durar cero minutos |
| Zona horaria | Inicio 2023-06-01T10:00:00-05:00 y fin 2023-06-01T14:30:00Z | Rechazada: el fin ocurre antes del inicio |
| Válido | Inicio 10:00, fin 11:00 | Aceptada |

## Regla 3. No se aceptan más inscripciones que los cupos del evento

| Caso | Situación | Resultado esperado |
|---|---|---|
| Límite | 20 cupos y 19 inscritos activos; se inscribe una persona más | Aceptada: ocupa el último cupo |
| Rechazo | 20 inscritos activos; se intenta una inscripción más | Rechazada: "Este evento ya no tiene cupos disponibles." |
| Entrada inválida | Los cupos no son un entero positivo o el conteo de inscritos activos no es un entero no negativo | Rechazada con un mensaje que indica qué dato corregir |

## Regla 4. Una persona no puede inscribirse dos veces al mismo evento

| Caso | Situación | Resultado esperado |
|---|---|---|
| Rechazo | Ana tiene dos intentos activos para el mismo evento y vuelve a intentarlo | Rechazada: "Ya tienes una inscripción activa en este evento." |
| Válido | Ana se inscribe en otro evento distinto | Aceptada |
| Límite | Ana cancela su inscripción y se inscribe de nuevo, con cupos disponibles | Aceptada |

## Dónde se aplica cada regla

| Regla | Archivo de la regla | Dónde la llama el servicio | Restricción de base de datos | Archivo de pruebas |
|---|---|---|---|---|
| Cruces de citas activas | `backend/src/services/rules/no-cruces-citas.js` | `backend/src/services/agendar-cita.js` (`agendarCita`) y `backend/src/services/reprogramar-cita.js` (`reprogramarCita`) | `citas_sin_cruce` | `backend/tests/unit/no-cruces-citas.test.js` |
| Fin posterior al inicio y duración de una hora | `backend/src/services/rules/horas-validas.js` | `backend/src/services/agendar-cita.js` (`agendarCita`) y `backend/src/services/reprogramar-cita.js` (`reprogramarCita`) | `citas_fin_posterior_inicio` y `citas_duracion_una_hora` | `backend/tests/unit/horas-validas.test.js` |
| Cupos de eventos | `backend/src/services/rules/cupos-evento.js` | `backend/src/services/inscripciones.js` (`inscribirse`) | solo servicio | `backend/tests/unit/cupos-evento.test.js` |
| Una inscripción activa por persona y evento | `backend/src/services/rules/inscripcion-unica.js` | `backend/src/services/inscripciones.js` (`inscribirse`) | índice único parcial `inscripciones_activa_unica` | `backend/tests/unit/inscripcion-unica.test.js` |
| Franja horaria de citas | `backend/src/services/rules/franja-horaria.js` | `backend/src/services/agendar-cita.js` (`agendarCita`) y `backend/src/services/reprogramar-cita.js` (`reprogramarCita`) | solo servicio | `backend/tests/unit/franja-horaria.test.js` |
| No autoasignación del titular como profesional | `backend/src/services/rules/no-auto-asignacion.js` | `backend/src/services/agendar-cita.js` (`agendarCita`) | solo servicio | `backend/tests/unit/no-auto-asignacion.test.js` |

Cuando una regla también tiene respaldo en la base, son dos defensas: el servicio puede dar un mensaje claro y la base de datos conserva la garantía.

Las reglas devuelven `{ validar, mensaje }` cuando rechazan una operación. La regla de cupos recibe el conteo de inscripciones activas; el cálculo de ese conteo depende del repositorio de inscripciones.
