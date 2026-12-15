# Informe de pruebas de usabilidad S6
## Univalle Salud y Bienestar

### 1. Objetivo

Evaluar si las personas pueden orientarse en las pantallas, completar tareas habituales y entender qué ocurre al cambiar entre pestañas, cancelar una cita o inscripción y usar las acciones de administración.

Este documento registra las funciones observadas en el código y propone tareas para una evaluación con participantes. **Las sesiones de usabilidad están pendientes de ejecución**; no se presentan resultados ni opiniones de participantes.

### 2. Alcance

Se consideran estos flujos del frontend:

- Navegación entre pantallas disponibles para cada rol.
- Pestañas **Próximas**, **Historial** y **Canceladas** de “Mis citas”.
- Consulta de detalles de una cita.
- Cancelación y reprogramación desde el cronograma profesional.
- Inscripción a eventos y consulta/cancelación desde “Mis inscripciones”.
- Gestión de eventos para administración, incluida la confirmación para cancelar un evento.
- Búsqueda de cuentas y cambio de rol o estado en Gestión de usuarios; consulta de la Bitácora con filtros.

La revisión se basa en inspección del código y pruebas automatizadas existentes. No sustituye una sesión observada con usuarios.

### 3. Estado de ejecución y método

**Estado:** protocolo preparado; sesiones con participantes pendientes.

Cuando se ejecute, se recomienda una prueba moderada, con tareas redactadas como objetivos —sin indicar qué botón deben presionar— y observación de lo que cada persona intenta hacer. Registrar por tarea:

- Si la persona la completó sin ayuda, con ayuda o no la completó.
- Tiempo hasta completar o abandonar.
- Errores, retrocesos y acciones no esperadas.
- Dudas expresadas y comentarios textuales, sin interpretarlos como hechos generales.
- Rol asignado y estado de datos usado en la sesión.

Usar únicamente cuentas y datos ficticios en un ambiente de prueba. No intentar eliminar datos reales. El número de participantes, fechas y resultados se completarán después de realizar las sesiones; todavía no están disponibles.

### 4. Participantes previstos

Invitar personas que representen, según disponibilidad, los perfiles de usuario de la plataforma:

- Usuario que agenda citas y participa en eventos.
- Profesional que consulta y gestiona su cronograma.
- Administrador que revisa eventos y opciones administrativas.

No se registra aquí una muestra real: **la selección y cantidad de participantes están pendientes**.

### 5. Tareas de evaluación

| ID | Perfil | Tarea para presentar al participante | Criterio observable de finalización |
|---|---|---|---|
| T1 | Usuario | Encuentra las citas próximas y luego una cita del historial. | Llega a las pestañas correctas y distingue las citas que aparecen en cada una. |
| T2 | Usuario | Busca citas canceladas y abre los detalles de una. | Encuentra la cita y localiza su estado y, si están disponibles, los datos de cancelación. |
| T3 | Usuario | Desde la navegación, encuentra los eventos y se inscribe en uno disponible. | Completa la acción y reconoce el mensaje de éxito y el cambio mostrado en cupos. |
| T4 | Usuario | Encuentra “Mis inscripciones” y cancela una inscripción activa. | Completa la cancelación, entiende la confirmación y el mensaje final. |
| T5 | Profesional | Encuentra una cita en el cronograma y abre sus detalles. | Identifica la cita y encuentra las acciones disponibles. |
| T6 | Profesional | Cancela una cita de prueba e indica el motivo. | Entiende que debe escribir un motivo y confirmar la cancelación; identifica el mensaje final. |
| T7 | Administrador | En Gestión de eventos, explica qué ocurrirá al usar “Cancelar evento” y revisa la confirmación. | Entiende que el evento queda cancelado y que sus inscripciones se conservan. No usar datos reales. |
| T8 | Administrador | Busca una cuenta de prueba por su documento en Gestión de usuarios y desactívala. | Encuentra la cuenta, guarda el cambio y entiende que desactivar conserva el historial y no elimina la cuenta. |

Durante las tareas no se debe sugerir la respuesta. Si la persona se bloquea, registrar el bloqueo antes de ofrecer ayuda.

### 6. Hallazgos de inspección del código
*No son resultados de pruebas con participantes.*

#### 6.1 Pestañas de citas

“Mis citas” ofrece las pestañas **Próximas**, **Historial** y **Canceladas**, con un conteo por pestaña. El contenido se filtra según el estado y la fecha de la cita. Si no existen citas, se muestra un estado vacío general; si hay citas, pero ninguna corresponde a la pestaña seleccionada, aparece un mensaje de pestaña vacía.

Las pruebas automatizadas cubren el filtrado, la diferencia entre lista vacía y pestaña vacía, y la interacción de clic en las pestañas. No prueban si las etiquetas y conteos son comprensibles para participantes ni sustituyen probar el uso real con teclado o ratón.
#### 6.2 Cancelar una cita no es eliminarla

En el cronograma profesional, la acción es **Cancelar cita**. Se pide un motivo de 1 a 500 caracteres y una confirmación. Si tiene éxito, la interfaz muestra el resultado y recarga el cronograma. La prueba automatizada existente verifica el envío y la actualización de la cita; aún se requiere evaluar con personas si el motivo y la confirmación son claros.

#### 6.3 Cancelar una inscripción

“Mis inscripciones” permite cancelar una inscripción activa. Antes de enviar la solicitud, un diálogo muestra el evento y advierte que se libera el cupo; la persona puede conservar la inscripción. En la prueba T4 conviene observar si entiende esa consecuencia.

#### 6.4 Cancelar un evento en la vista administrativa

La pantalla está conectada al servidor. **Cancelar evento** pide confirmación y deja el evento en estado cancelado; el registro y sus inscripciones se conservan. No existe una eliminación definitiva.

#### 6.5 Gestión de usuarios

La pantalla busca una cuenta por su documento exacto y permite cambiar su rol, activarla o desactivarla. No lista todas las cuentas ni permite borrarlas. La búsqueda no muestra el rol ni el estado actual; la pantalla los informa después de guardar. La tarea T8 debe hacerse con una cuenta de prueba.

#### 6.6 Mejoras hechas el 15/dic/2026

Salen de la inspección y de medir la interfaz con datos simulados, no de sesiones con participantes.

| Situación anterior | Mejora |
|---|---|
| La cita se confirmaba sin revisar los datos | Resumen con atención, profesional, fecha y hora |
| Inscribirse y cancelar una inscripción eran inmediatos | Piden confirmación |
| Al recargar Eventos se perdía "Ya inscrito" | Se consulta al abrir la pantalla |
| Inicio mostraba citas de ejemplo | Muestra la próxima cita real o propone agendar |
| Las listas vacías no decían qué hacer | Varias ofrecen el siguiente paso |
| No se podía revisar la contraseña escrita | Botón "Mostrar" |
| El formulario de eventos mostraba un error general | El error aparece junto al campo |
| Los datos de un evento editado pasaban al formulario de crear | El formulario empieza vacío |
| Al reprogramar desde el cronograma se adivinaba la hora | Se muestran las horas libres de ese día |
| La sesión vencía sin aviso | Aviso previo y opción de continuar |
| No había ayuda visible en las pantallas | Pie con el correo y el horario de atención |

### 7. Evidencia disponible

#### 7.1 Pruebas automatizadas

Las pruebas existentes verifican partes de estos flujos, pero no constituyen una prueba de usabilidad:

- `frontend/src/pages/citas/Appointments.test.tsx`: filtros de pestañas, estados vacíos, paginación y detalles.
- `frontend/src/pages/citas/ScheduleGrid.test.tsx`: cancelación con motivo, respuesta del servidor y actualización.
- `frontend/src/pages/accessibility.test.tsx`: comprobación automatizada de accesibilidad de pantallas y diálogos.
- `frontend/src/pages/eventos/Events.test.tsx`: inscripción, y creación, edición y cancelación de eventos.
- `frontend/src/pages/confirmaciones.test.tsx`: confirmaciones, resumen de la cita y pestañas con teclado.

Resultado de la suite completa del frontend el 15/dic/2026: 391 pruebas aprobadas en 36 archivos.

#### 7.2 Capturas de interfaz de referencia

Las siguientes capturas ilustran pantallas relacionadas con las tareas. Son evidencia visual de la interfaz, no registros de sesiones ni prueba de que una persona haya completado una tarea.

##### Inicio y navegación

![Pantalla de inicio en vista móvil](imagenes/390-inicio.png)

##### Mis citas

![Pantalla de Mis citas en vista móvil](imagenes/390-mis-citas.png)

##### Eventos

![Pantalla de eventos en vista móvil](imagenes/390-eventos.png)

##### Mis inscripciones

![Pantalla de Mis inscripciones en vista móvil](imagenes/390-inscripciones.png)

### 8. Resultados de sesiones

**Pendientes.** La guía y las tablas para cinco personas, con el cuestionario SUS, están en `docs/guia-verificacion-manual.md`. No se realizaron sesiones con participantes, por lo que todavía no hay tareas completadas o fallidas, tiempos, problemas observados, comentarios ni puntuaciones que reportar.

Al finalizar cada sesión, agregar a esta sección el número real de participantes, fecha, dispositivo/navegador si se registra, resultados observados por tarea y cualquier cita textual autorizada. Separar observaciones de interpretación y no generalizar a todas las personas a partir de una sesión individual.

### 9. Conclusión provisional

La interfaz implementa pestañas de citas, flujos reales para cancelar citas e inscripciones y búsqueda y cambio de rol o estado en Gestión de usuarios. La gestión de eventos también está conectada: cancelar un evento conserva el registro y sus inscripciones.

Estas observaciones provienen del código, no de participantes. La conclusión sobre facilidad de uso queda pendiente hasta completar las tareas con personas y registrar evidencia real.