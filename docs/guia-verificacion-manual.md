# Guía de verificación manual

Pasos para comprobar lo que las pruebas automáticas no pueden demostrar. Las tablas están **en blanco a
propósito**: se llenan solo con lo que se haya hecho y observado de verdad. Los resultados se resumen después
en `informe-accesibilidad.md` e `informe-usabilidad.md`.

## Antes de empezar

1. Usa la versión que incluye los cambios de accesibilidad y anota el commit: `git log -1 --format=%h`.
2. Usa cuentas y datos ficticios, con **al menos una cita próxima, una cancelada y un evento con cupos**. Una
   lista vacía no sirve: en la revisión anterior, "Mis citas" se miró sin citas y no se vio que se desbordaba.
3. Guarda las capturas en `docs/imagenes/` con un nombre que diga qué muestran.
4. Escribe **Cumple**, **No cumple** o **No probado**. Si no cumple, describe qué pasó.

| Dato | Valor |
|---|---|
| Commit | |
| Fecha | |
| Navegador y versión | |
| Persona que verificó | |

## 1. Recorrido solo con teclado

Guarda el mouse. `Tab` avanza, `Shift + Tab` retrocede, `Enter` o `Espacio` activan, `Esc` cierra y las flechas
cambian de pestaña en "Mis citas" y desplazan el cronograma.

| Recorrido | Qué debe pasar | Resultado | Observación |
|---|---|---|---|
| Primer `Tab` con la sesión iniciada | Aparece "Saltar al contenido principal" y `Enter` lleva al contenido | | |
| Iniciar sesión | Se llega a todo; "Mostrar" permite ver la contraseña | | |
| Registro con campos vacíos | El foco va al primer campo con error | | |
| Agendar una cita (4 pasos) | Al cambiar de paso, el foco va a su título; el resumen aparece antes de confirmar | | |
| Mis citas: pestañas | `←` `→` `Inicio` `Fin` cambian de pestaña | | |
| Mis citas: detalles, reprogramar y cancelar | El foco entra al diálogo, no se sale y vuelve al botón con `Esc` | | |
| Inscribirse a un evento | Pide confirmación; después se anuncia el resultado | | |
| Cancelar una inscripción | Pide confirmación y permite conservarla | | |
| Cronograma (profesional) | El foco va al detalle y vuelve a la cita al cerrarlo | | |
| Crear evento (administrador) | El foco va al campo con error | | |
| Usuarios y Bitácora (administrador) | Se llega a todos los filtros, resultados y páginas | | |
| Todas | El foco siempre se ve y ninguna barra fija lo tapa | | |

## 2. NVDA

1. Instala NVDA desde nvaccess.org y ábrelo con `Ctrl + Alt + N`.
2. Apaga "Leer en voz alta" en la aplicación para no oír dos voces.
3. Teclas: `H` siguiente encabezado, `D` siguiente región, `F` siguiente campo, `NVDA + F7` lista de elementos.

### Agendar una cita

| Paso | Qué debería oírse | Resultado | Observación |
|---|---|---|---|
| Abrir "Agendar cita" | El título de la pantalla | | |
| Elegir especialidad y continuar | "Psicología", si está elegida, y el título del paso siguiente | | |
| Elegir fecha | La fecha de cada día y cuáles no están disponibles | | |
| Elegir hora | "10:00 · Disponible" u "Ocupado" | | |
| Resumen | Atención, profesional, fecha y hora | | |
| Confirmar | El mensaje de éxito, sin tener que buscarlo | | |

### Inscribirse a un evento

| Paso | Qué debería oírse | Resultado | Observación |
|---|---|---|---|
| Botón "Inscribirme" | El botón y el nombre del evento | | |
| Diálogo | "Confirmar inscripción" y los datos del evento | | |
| Confirmar | "Tu inscripción a … fue confirmada" | | |
| Volver a la tarjeta | "Ya inscrito", no disponible | | |

### Lectura en voz alta (sin NVDA)

| Comprobación | Resultado | Observación |
|---|---|---|
| Está apagada la primera vez que se entra | | |
| Al activarla se oye el aviso en español | | |
| Lee al pasar el mouse y al moverse con `Tab` | | |
| `Esc` la calla | | |
| No dice la contraseña, tampoco cuando está visible | | |

## 3. Zoom al 200 % y anchos de 320 y 390 px

- **Zoom:** ventana de 1280 px de ancho y `Ctrl` + `+` hasta 200 %.
- **Anchos:** `F12`, `Ctrl + Shift + M` y escribe 320 o 390 en el ancho.
- Cumple si no hay desplazamiento horizontal de la página, texto cortado ni controles tapados. El cronograma y
  las tablas sí pueden desplazarse dentro de su propio recuadro.

| Pantalla | Zoom 200 % | 390 px | 320 px | Observación |
|---|---|---|---|---|
| Inicio de sesión | | | | |
| Registro | | | | |
| Inicio | | | | |
| Agendar cita (paso 4) | | | | |
| Mis citas, **con citas** | | | | |
| Diálogo de reprogramar | | | | |
| Eventos | | | | |
| Mis inscripciones | | | | |
| Perfil | | | | |
| Cronograma (profesional) | | | | |
| Panel (administrador) | | | | |
| Usuarios y Bitácora (administrador) | | | | |

## 4. Lighthouse

1. Abre una ventana de incógnito, para que las extensiones no alteren el puntaje.
2. Mide el sitio publicado o la versión construida (`npm run build`). El servidor de desarrollo da un rendimiento
   mucho más bajo que el real.
3. `F12` → **Lighthouse** → marca **Accessibility** y **Performance** → **Mobile** → **Analyze page load**.
4. La aplicación no tiene una dirección por pantalla y al recargar vuelve a la inicial. Para medir las demás,
   ve a la pantalla y usa el modo **Snapshot** (mide accesibilidad, no rendimiento de carga).
5. La captura debe mostrar **los puntajes**.

| Pantalla | Modo | Accesibilidad | Rendimiento | Problemas reportados | Captura |
|---|---|---|---|---|---|
| Inicio de sesión | Navigation | | | | |
| Inicio | Navigation | | | | |
| Agendar cita | Snapshot | | No aplica | | |
| Mis citas | Snapshot | | No aplica | | |
| Eventos | Snapshot | | No aplica | | |
| Cronograma | Snapshot | | No aplica | | |

## 5. Prueba de usabilidad con 5 personas

1. Pide permiso para tomar notas y no registres nombres: usa P1 a P5.
2. Explica que se evalúa la aplicación, no a la persona.
3. Lee cada tarea tal como está, sin decir qué botón usar, y mide el tiempo.
4. Si se bloquea, anótalo **antes** de ayudar.

| Tarea | Texto para leer |
|---|---|
| A | "Necesitas hablar con alguien de psicología la próxima semana. Pide la cita." |
| B | "Te surgió un imprevisto. Cambia esa cita para otro día." |
| C | "Busca una actividad de Bienestar que te interese e inscríbete." |
| D | "Ya no puedes ir a esa actividad. Libera tu cupo." |
| E | "Quieres cambiar tu contraseña. Muéstrame dónde lo harías." |

Éxito: **2** sin ayuda, **1** con ayuda, **0** no la completó.

| Persona | Perfil | A: éxito / tiempo / errores | B | C | D | E |
|---|---|---|---|---|---|---|
| P1 | | | | | | |
| P2 | | | | | | |
| P3 | | | | | | |
| P4 | | | | | | |
| P5 | | | | | | |

### Cuestionario SUS

Se responde al terminar, de 1 (muy en desacuerdo) a 5 (muy de acuerdo).

1. Creo que me gustaría usar esta aplicación con frecuencia.
2. La aplicación me pareció innecesariamente compleja.
3. La aplicación me pareció fácil de usar.
4. Creo que necesitaría ayuda de una persona técnica para usarla.
5. Las funciones me parecieron bien integradas.
6. Me pareció que había demasiada inconsistencia.
7. Creo que la mayoría de las personas aprendería a usarla rápido.
8. La aplicación me pareció muy incómoda de usar.
9. Me sentí con confianza al usarla.
10. Tuve que aprender muchas cosas antes de poder usarla.

**Cálculo por persona:** en las preguntas impares, respuesta − 1; en las pares, 5 − respuesta. Se suman los diez
valores y el total se multiplica por 2,5. El resultado va de 0 a 100 y no es un porcentaje. Como referencia, 68 es
el promedio habitual. Con cinco personas, el promedio orienta pero no representa a toda la universidad.

| Persona | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | SUS |
|---|---|---|---|---|---|---|---|---|---|---|---|
| P1 | | | | | | | | | | | |
| P2 | | | | | | | | | | | |
| P3 | | | | | | | | | | | |
| P4 | | | | | | | | | | | |
| P5 | | | | | | | | | | | |
| **Promedio** | | | | | | | | | | | |
