# Informe de accesibilidad: Univalle Salud y Bienestar
 

## 1. Objetivo y alcance

Registrar la revisión de accesibilidad realizada sobre el frontend mediante inspección del código y pruebas automatizadas, distinguiendo esa evidencia de las comprobaciones manuales pendientes.

Las pruebas automatizadas cubren nueve pantallas en su estado inicial, ocho estados de ventanas modales, el componente `Modal`, el componente `Field` y la ausencia de URLs HTTP(S) en los recursos locales revisados. Estas pruebas no equivalen a una auditoría visual en navegador.

**Comprobaciones manuales realizadas:** navegación por teclado en las pantallas indicadas en la sección 6, prueba con lector de pantalla NVDA en los elementos descritos en la sección 7, revisión visual al 200 % en las pantallas de la sección 8 y revisión de la vista móvil a 390 px en las pantallas de la sección 9. También se verificó manualmente el mensaje de error del inicio de sesión y la respuesta HTTP 401.

 
> **Actualización del 15/dic/2026.** La sección 15 resume los cambios y el estado por criterio. Las comprobaciones
> manuales de las secciones 6 a 9 se hicieron **antes** de esos cambios, que tocaron todas las pantallas: hay que
> repetirlas con `docs/guia-verificacion-manual.md`.

## 2. Norma de referencia
 
Se usó como guía **WCAG 2.2, nivel AA**. Los criterios citados en este informe son:
 
| Criterio | Nombre |
|---|---|
| 1.3.1 | Información y relaciones |
| 1.4.3 | Contraste mínimo (texto) |
| 1.4.4 | Cambio de tamaño del texto |
| 1.4.10 | Reflow (adaptación a 320 px) |
| 1.4.11 | Contraste de elementos no textuales |
| 2.1.1 / 2.1.2 | Teclado / Sin trampas de teclado |
| 2.4.3 | Orden del foco |
| 2.4.7 | Foco visible |
| 2.5.8 | Tamaño del objetivo (mínimo 24 px) |
| 3.1.1 | Idioma de la página |
| 3.3.1 / 3.3.2 | Identificación de errores / Etiquetas o instrucciones |
| 4.1.3 | Mensajes de estado |
 
## 3. Metodología

| Prueba | Herramienta | Cómo se hizo |
|---|---|---|
| Teclado manual | Teclado, sin mouse | Se revisó la navegación mediante teclado en las pantallas descritas en la sección 6. La revisión de los modales y de las pantallas que aparecen como «No verificado» queda pendiente. |
| Lector de pantalla | NVDA | Se realizó una revisión con NVDA de los elementos descritos en la sección 7. Se documentaron los resultados observados; las comprobaciones que aparecen como pendientes en esa sección no se consideran verificadas. |
| Zoom al 200 % | Navegador | Se revisaron las pantallas indicadas en la sección 8 utilizando un zoom del 200 %. Se registraron las observaciones y evidencias correspondientes. |
| Vista móvil a 390 px | Herramientas de desarrollo del navegador | Se revisaron las pantallas indicadas en la sección 9 con un ancho de 390 px y se documentaron las observaciones mediante capturas. |
| Lighthouse | Chrome o Edge | La auditoría queda pendiente de registrar con su puntuación y resultados. No se considera validada hasta completar y documentar la medición. |
| Accesibilidad automatizada | Vitest, Testing Library y `vitest-axe` | Desde `frontend/`: `npm test -- src/pages/accessibility.test.tsx src/components/modal-accessibility.test.tsx src/components/ui-field.test.tsx src/recursos-locales.test.ts`. Resultado registrado: 25 pruebas aprobadas en 4 archivos. Las comprobaciones axe desactivan la regla `color-contrast` y filtran impactos `serious` y `critical`. |
| Límite Retry-After | Vitest | Desde `frontend/`: `npm test -- src/pages/auth-429.test.tsx`. Resultado registrado: 2 pruebas aprobadas. |
| Mensaje de error de inicio de sesión | Navegador y herramientas de desarrollo | Se verificó manualmente el mensaje de error y la respuesta HTTP 401 ante credenciales incorrectas, según lo documentado en la sección 11. |
| Contraste | Cálculos de luminancia relativa WCAG 2.x | Se conservaron los cálculos documentados en la sección 5. Durante esta revisión no se repitieron los cálculos ni se verificaron los valores con una herramienta de contraste del navegador. |
 
## 4. Resumen de resultados
 
| Prueba | Resultado registrado |
|---|---|
| Teclado manual por pantalla | Revisión parcial anterior a los cambios (sección 6); pendiente de repetir |
| Teclado en `Modal` | Cuatro pruebas automatizadas pasaron; falta comprobación manual en la aplicación |
| Lector de pantalla | Revisión anterior a los cambios (sección 7); pendiente de repetir |
| Zoom al 200 % | Revisión anterior a los cambios (sección 8); pendiente de repetir |
| Vista de 390 px | Revisión anterior a los cambios (sección 9); pendiente de repetir |
| Lighthouse | Pendiente; no se ejecutó la auditoría |
| Pruebas automatizadas dirigidas | 25 pruebas aprobadas en 4 archivos. Las pruebas axe excluyen contraste y verifican únicamente impactos `serious` o `critical` |
| Pruebas de Retry-After | 2 pruebas aprobadas en `auth-429.test.tsx` |
| Contraste de la paleta | Se conservan los cálculos previamente documentados en la sección 5; no se verificaron con una herramienta del navegador durante esta revisión |

Estos resultados corresponden al 11/dic/2026. El de la suite completa actual está en la sección 15.
 
## 5. Revisión del código y la paleta
 
### 5.1 Aspectos que ya cumplen
 
| Aspecto | Evidencia en el código | Criterio |
|---|---|---|
| Idioma declarado | `<html lang="es">` en `index.html` | 3.1.1 |
| Zoom permitido | La etiqueta `viewport` no bloquea el escalado | 1.4.4 |
| Título de página descriptivo | `nexo UV · Salud y Bienestar` | 2.4.2 |
| Foco visible | Botones, campos y áreas de texto usan `outline: 3px solid var(--ink)` con separación de 2 px; el campo de búsqueda también declara un foco de 3 px en `--ink` | 2.4.7 |
| Respeto por el movimiento reducido | Bloque `prefers-reduced-motion` que desactiva animaciones y transiciones | Buena práctica |
| Objetivos táctiles amplios | Botones, pestañas y navegación entre 40 y 58 px de alto (el mínimo AA es 24 px) | 2.5.8 |
| Diseño adaptable | Puntos de quiebre a 1000 px y 760 px, con navegación inferior en móvil | 1.4.10 |
| Grilla semanal (S3) | En `frontend/src/pages/citas/ScheduleGrid.tsx` el código presenta los siete días, de lunes a domingo, y las horas de 10:00 a 19:00 (se atiende de lunes a sábado). `ScheduleGrid.test.tsx` comprueba que se consulte la semana de lunes a domingo | Alcance S3 |
| Foco de modal (S4) | `Modal` enfoca al abrir, cicla Tab/Shift+Tab, cierra con Escape y restaura el foco; 4 pruebas automatizadas pasaron | 2.1.2, 2.4.3 |
| Ayuda y error de campo (S4) | `Field` enlaza ayuda/error con `aria-describedby` y marca errores con `aria-invalid`; las dos pruebas del componente pasaron en la ejecución dirigida | 1.3.1, 3.3.1, 3.3.2 |
| Avisos (S4) | Los avisos usan `role="status"` o `role="alert"`. El texto accesible del límite 429 es estable y el contador visual está oculto a lectores de pantalla; las dos pruebas actuales de Retry-After pasaron | 4.1.3 |
| Fuentes propias | Poppins y Lato autoalojadas con `@fontsource`; no dependen de servicios externos | Disponibilidad |
| Texto de error legible | `#a51f2b` sobre blanco, 7,4:1 | 1.4.3 |
 
### 5.2 Contraste de la paleta
 
Los valores de contraste de la tabla son los cálculos de luminancia relativa ya consignados en el informe. No se repitieron ni se verificaron con una herramienta del navegador durante esta revisión. El mínimo es **4,5:1** para texto normal y **3:1** para elementos de interfaz.
 
| Uso | Primer plano / fondo | Contraste | Resultado |
|---|---|---|---|
| Texto principal sobre tarjetas | `#1d3557` / `#ffffff` | 12,4:1 | Cumple (AAA) |
| Texto principal sobre el fondo de la página | `#1d3557` / `#f1faee` | 11,6:1 | Cumple (AAA) |
| Texto secundario sobre tarjetas | `#566881` / `#ffffff` | 5,7:1 | Cumple (AA) |
| Texto secundario sobre el fondo de la página | `#566881` / `#f1faee` | 5,3:1 | Cumple (AA) |
| Botón principal | `#ffffff` / `#c62f3c` | 5,4:1 | Cumple (AA) |
| Texto en rojo (etiquetas, enlaces) | `#c62f3c` / `#ffffff` | 5,4:1 | Cumple (AA) |
| Mensajes de error | `#a51f2b` / `#ffffff` | 7,4:1 | Cumple (AAA) |
| Borde de campos de formulario | `#457b9d` / `#ffffff` | 4,6:1 | Cumple (3:1) |
| Texto de ayuda dentro de campos (*placeholder*) | `#566881` / `#ffffff` | 5,7:1 | Cumple AA según el cálculo previo; `--muted` es el color declarado actualmente |
| Borde claro | `#a8dadc` / `#ffffff` | 1,5:1 | No alcanza 3:1 si se usa como único límite visual necesario para identificar un control; no se verificó visualmente cada uso |
| Anillo de foco sobre blanco | `#1d3557` / `#ffffff` | 12,4:1 | Cumple según el cálculo previo; el CSS actual declara `outline: 3px solid var(--ink)` |
 
No se adjuntan capturas de una herramienta de contraste del navegador: no se realizó esa comprobación en esta revisión.
 
## 6. Prueba de teclado

Se realizó una revisión manual de accesibilidad mediante navegación por teclado, sin utilizar el mouse. En las pantallas revisadas se comprobó el avance entre elementos con `Tab`, el retroceso con `Shift + Tab` y la activación de botones y enlaces con `Enter`. También se comprobó el uso de las teclas de dirección en los controles que permiten esta interacción.

Los resultados se registran según las comprobaciones realizadas. Las pantallas que todavía no se han revisado permanecen como **No verificado**.

| Pantalla | Se llega a todo con Tab | Orden lógico | Foco visible | Se opera con Enter/Espacio | Observaciones | Captura |
|---|---|---|---|---|---|---|
| Inicio de sesión | Sí | Sí | Sí | Sí | Navegación y activación de elementos comprobadas. | `imagenes/teclado-inicio-sesion-1.png` y `imagenes/teclado-inicio-sesion-2.png` |
| Registro | No verificado | No verificado | No verificado | No verificado | Pendiente de revisión manual. | No generada |
| Inicio del paciente | No verificado | No verificado | No verificado | No verificado | Pendiente de revisión manual. | No generada |
| Agendar cita (4 pasos) | Sí | Sí | Sí | Sí | Navegación y operación mediante teclado comprobadas. | `imagenes/teclado-agendar-cita-1.png` y `imagenes/teclado-agendar-cita-2.png` |
| Mis citas | Sí | Sí | Sí | Sí | Navegación y activación de elementos comprobadas. | `imagenes/teclado-mis-citas-1.png` y `imagenes/teclado-mis-citas-2.png` |
| Eventos | Sí | Sí | Sí | Sí | Navegación y operación mediante teclado comprobadas. | `imagenes/teclado-eventos-1.png` |
| Agenda del profesional | No verificado | No verificado | No verificado | No verificado | Pendiente de revisión manual. | No generada |
| Panel del administrador | No verificado | No verificado | No verificado | No verificado | Pendiente de revisión manual. | No generada |
| Bitácora (filtros y tabla) | No verificado | No verificado | No verificado | No verificado | Pendiente de revisión manual. | No generada |
| Usuarios (buscador y diálogos) | No verificado | No verificado | No verificado | No verificado | Pendiente de revisión manual. | No generada |
| Mis inscripciones | Sí | Sí | Sí | Sí | Navegación y operación mediante teclado comprobadas. | `imagenes/teclado-mis-inscripciones-1.png` |
| Mi perfil | Sí | Sí | Sí | Sí | Navegación y activación de elementos comprobadas. | `imagenes/teclado-mi-perfil-1.png` |

### Ventanas modales

| Comprobación | Resultado | Observaciones |
|---|---|---|
| El foco entra al modal al abrirlo | 1 prueba automatizada pasó | Falta comprobar manualmente los modales reales. |
| El foco no escapa al fondo mientras está abierto | 2 pruebas automatizadas de ciclo Tab/Shift + Tab pasaron | Falta comprobar manualmente los modales reales. |
| `Esc` cierra el modal | 1 prueba automatizada pasó | Falta comprobar manualmente en la aplicación. |
| El foco vuelve al botón que lo abrió | La prueba automatizada de Escape verifica también el retorno del foco | Falta comprobar manualmente en la aplicación. |

### Estado de la revisión

La navegación mediante teclado fue comprobada en las pantallas indicadas como revisadas. Se verificó el uso de `Tab`, `Shift + Tab` y `Enter`, así como el comportamiento del foco y el orden de navegación.

Las pantallas marcadas como **No verificado** requieren una revisión manual antes de dar por finalizada la evaluación.

Las pruebas automatizadas complementan la revisión manual, pero no la sustituyen.

### Evidencias de navegación por teclado

Las capturas de pantalla se encuentran almacenadas en la carpeta `imagenes`, ubicada dentro de la documentación del proyecto.

### Evidencias de navegación por teclado

**Inicio de sesión**

![Navegación por teclado - Inicio de sesión](imagenes/teclado-inicio-sesion-2.png)

**Agendar cita**

![Navegación por teclado - Agendar cita 1](imagenes/teclado-agendar-cita-1.png)

![Navegación por teclado - Agendar cita 2](imagenes/teclado-agendar-cita-2.png)

**Mis citas**

![Navegación por teclado - Mis citas 1](imagenes/teclado-mis-citas-1.png)

![Navegación por teclado - Mis citas 2](imagenes/teclado-mis-citas-2.png)

**Eventos**

![Navegación por teclado - Eventos](imagenes/teclado-eventos-1.png)

**Mis inscripciones**

![Navegación por teclado - Mis inscripciones](imagenes/teclado-mis-inscripciones-1.png)

**Mi perfil**

![Navegación por teclado - Mi perfil](imagenes/teclado-mi-perfil-1.png)


  
## 7. Prueba con lector de pantalla (NVDA)

Se realizó una prueba manual con el lector de pantalla **NVDA (NonVisual Desktop Access)** en la plataforma Univalle Salud y Bienestar, con el propósito de comprobar que los elementos principales de la interfaz fueran identificados y comunicados correctamente mediante tecnología asistiva.

Durante la revisión se verificaron las etiquetas de los campos, los textos de ayuda, los mensajes de error, los nombres accesibles de los botones y la navegación por los encabezados y controles de la interfaz.

| Comprobación | Resultado | Observaciones |
|---|---|---|
| Cada campo se anuncia con su etiqueta | Correcto | NVDA identificó las etiquetas asociadas a los campos del formulario. |
| Los textos de ayuda se leen junto al campo | Correcto | Se verificó la lectura de los textos de ayuda y su relación con los controles correspondientes. |
| Los errores del servidor se anuncian al aparecer | Correcto | Los mensajes de error se identificaron mediante el lector de pantalla. |
| Los botones con solo icono tienen nombre | Correcto | NVDA identificó los nombres accesibles de los botones de navegación semanal y cierre de detalles. |
| Los encabezados permiten navegar la pantalla | Correcto | Se comprobó la navegación por los encabezados mediante los comandos de NVDA. |
| La tabla de usuarios se lee con sus encabezados | No aplica | La pantalla de Gestión de usuarios muestra los resultados de la búsqueda como tarjetas, sin tabla. Falta revisarla con lector de pantalla. |
| Los estados de carga, vacío y error se anuncian | Correcto, con observaciones | Se identificaron los mensajes de carga y error. El estado vacío requiere una revisión adicional de su anuncio automático, ya que no cuenta con una región ARIA viva propia. |

**Resultado general:** la prueba permitió comprobar el reconocimiento de los principales elementos de la interfaz mediante NVDA. Se identificaron correctamente las etiquetas, los mensajes y los nombres accesibles de los controles evaluados. Se mantiene como aspecto por revisar el anuncio automático de los estados vacíos.


## 8. Zoom al 200 %

### Comprobaciones

- Texto completo, sin cortes.
- Sin desplazamiento horizontal de la página.
- Botones y formularios usables.
- Navegación visible.

Las pantallas de la tabla fueron revisadas visualmente al 200 %. En las pantallas informadas, se verificó que el texto no se cortara, no hubiera desplazamiento horizontal y que botones y formularios fueran usables. La visibilidad de navegación no se registró por separado.

| Pantalla | Resultado | Observación |
|---|---|---|
| Inicio | Correcto | Se ve bien: sin texto cortado ni desplazamiento horizontal; botones y formularios usables. |
| Inicio de sesión | Correcto | Se ve bien: sin texto cortado ni desplazamiento horizontal; botones y formularios usables. |
| Registro | Correcto | Se ve bien: sin texto cortado ni desplazamiento horizontal; botones y formularios usables. |
| Eventos | Correcto | Se ve bien: sin texto cortado ni desplazamiento horizontal; botones y formularios usables. |
| Mis inscripciones | Correcto | Se ve bien: sin texto cortado ni desplazamiento horizontal; botones y formularios usables. |
| Perfil | Correcto | Se ve bien: sin texto cortado ni desplazamiento horizontal; botones y formularios usables. |

## Zoom al 200 %

### Pantalla de inicio
![Pantalla de inicio con zoom al 200 %](imagenes/image-2.png)

### Pantalla de agendar cita
![Pantalla de agendar cita con zoom al 200 %](imagenes/image-3.png)

### Pantalla de mis citas
![Pantalla de mis citas con zoom al 200 %](imagenes/image-10.png)

### Pantalla de eventos
![Pantalla de eventos con zoom al 200 %](imagenes/image-11.png)

### Pantalla de mis inscripciones
![Pantalla de mis inscripciones con zoom al 200 %](imagenes/image-12.png)

### Pantalla de perfil
![Pantalla de perfil con zoom al 200 %](imagenes/image-13.png)

## 9. Vista móvil a 390 px

### Comprobaciones

- Texto y controles sin cortes.
- Elementos sin superposición.
- Revisión visual de las pantallas indicadas a 390 px.

En las pantallas informadas, la revisión visual a 390 px confirmó que se ven bien, sin cortes ni elementos superpuestos. "Mis citas" se revisó **sin citas**: una medición posterior con datos mostró que la lista se desbordaba a 512 px y que el botón de cerrar sesión no aparecía. Ambos se corrigieron.

| Pantalla | Resultado | Observación |
|---|---|---|
| Inicio | Correcto | Sin cortes ni elementos superpuestos. |
| agendar cita | Correcto | Sin cortes ni elementos superpuestos. |
| Eventos | Correcto | Sin cortes ni elementos superpuestos. |
| Mis inscripciones | Correcto | Sin cortes ni elementos superpuestos. |
| Perfil | Correcto | Sin cortes ni elementos superpuestos. |

## Vista móvil (390 px)

### Pantalla de inicio
![Pantalla de inicio a 390 px](imagenes/390-inicio.png)

### Pantalla de agendar cita
![Pantalla de agendar cita a 390 px](imagenes/390-agendar.png)

### Pantalla de mis citas
![Pantalla de mis citas a 390 px](imagenes/390-mis-citas.png)

### Pantalla de eventos
![Pantalla de eventos a 390 px](imagenes/390-eventos.png)

### Pantalla de mis inscripciones
![Pantalla de mis inscripciones a 390 px](imagenes/390-inscripciones.png)

### Pantalla de perfil
![Pantalla de perfil a 390 px](imagenes/390-perfil.png)

El CSS también establece breakpoints responsive y desplazamiento horizontal en `.week-grid` y `.table-wrap`, con un ancho mínimo de 680 px para tablas. La comprobación descrita en esta sección corresponde a las seis pantallas de la tabla y no se extiende a otras vistas.
 
## 10. Lighthouse

**Pendiente de verificación manual.** No hay un puntaje registrado. Procedimiento: abrir DevTools, seleccionar **Lighthouse**, marcar **Accessibility** y pulsar **Analyze page load**.

| Pantalla | Puntaje de accesibilidad | Problemas encontrados | Captura |
|---|---|---|---|
| Inicio de sesión | Pendiente | Pendiente | Pendiente |

El archivo `imagenes/lighthouse-login.png` no muestra Lighthouse sino la pestaña Network de la pantalla de Inicio, por lo que no sirve como evidencia de un puntaje.

## 11. Mensajes de error en el login

### Comprobaciones

- Ingresar un documento o contraseña incorrectos y observar el mensaje.
- Comprobar si el mensaje comunica claramente el rechazo.
- Verificar en el código que el mensaje se presenta mediante `role="alert"`.
- Confirmar que el error incluye texto y no depende únicamente del color.
- Revisar en la pestaña **Network** que la respuesta del servidor sea HTTP 401.

En la comprobación manual se ingresaron credenciales incorrectas. Se observó el mensaje **“Documento o contraseña incorrectos.”**, considerado claro, y se verificó una respuesta HTTP 401 del servidor. El código coloca el mensaje en un elemento con `role="alert"` y presenta texto además del color. No se realizó una prueba de anuncio con lector de pantalla.

| Comprobación | Resultado | Observación |
|---|---|---|
| Mensaje con documento o contraseña incorrectos | Verificado manualmente | “Documento o contraseña incorrectos.” |
| Claridad del mensaje | Claro | Informa que el documento o la contraseña no son correctos. |
| Elemento con `role="alert"` | Presente en el código | El anuncio con lector de pantalla no se comprobó. |
| El error no depende solo del color | Verificado en la interfaz | El error incluye el mensaje textual. |
| Respuesta HTTP 401 | Verificada manualmente | El servidor respondió 401. |

![Mensaje de error en el inicio de sesión](imagenes/error-login.png)
## 12. Hallazgos y plan de corrección
 
Severidad: **Alta** (impide o dificulta usar la aplicación), **Media** (genera molestia o riesgo), **Baja** (mejora recomendada).
 
| ID | Hallazgo | Criterio | Severidad | Pantallas | Corrección propuesta | Estado |
|---|---|---|---|---|---|---|
| H-01 | El CSS actual define un anillo de foco de 3 px en `--ink`; el contraste de 12,4:1 sobre blanco es un cálculo previo, no revalidado con herramienta | 2.4.7, 1.4.11 | Alta | Controles interactivos | Mantener el foco visible y comprobarlo manualmente en las pantallas | Corregido en CSS; verificación visual pendiente |
| H-02 | Los placeholders usan actualmente `--muted` (`#566881`); el ratio de 5,7:1 sobre blanco proviene del cálculo previo | 1.4.3 | Media | Formularios | Mantener un color legible y comprobar el contraste de los estados reales | Corregido en CSS; medición visual pendiente |
| H-03 | `--line` (`#a8dadc`) tiene 1,5:1 sobre blanco según el cálculo previo; el riesgo depende de si ese borde es el único indicador necesario de un control | 1.4.11 | Media | Componentes que usan `--line` | Revisar en contexto los límites interactivos; usar un borde de mayor contraste si resulta necesario | Pendiente de revisión de uso; sin comprobación visual |
| H-04 | La hoja de estilos declara texto de 11 px para `th`. Ese tamaño, por sí solo, no demuestra incumplimiento de WCAG 1.4.4, que trata de la posibilidad de redimensionar texto | 1.4.4 | Baja | Encabezados de tabla | Comprobar manualmente la redimensión al 200 % y decidir si se requiere un ajuste de legibilidad | Pendiente de comprobación |
| H-05 | La grilla semanal y las tablas tienen contenido ancho; el CSS define scroll interno, pero no se verificó el reflow de página a 390 px | 1.4.10 | Media | Agenda profesional y pantallas con tabla | Comprobar el viewport y guardar evidencia real; ajustar CSS solo si se confirma desbordamiento de página | Pendiente de comprobación visual |
| H-06 | El modal debe contener el foco, cerrarse con **Esc** y devolver el foco al control que lo abrió | 2.1.2, 2.4.3 | Alta | Modales | Mantener la gestión del foco del componente `Modal` | Implementado; 4 pruebas automatizadas aprobadas; comprobación manual pendiente |
| H-07 | Los avisos deben anunciarse sin mover el foco; el texto accesible del límite 429 es estable | 4.1.3 | Media | Login, registro y estados compartidos | Mantener las regiones `status`/`alert` y evitar anunciar cada cambio del contador | Implementado en código; 2 pruebas Retry-After aprobadas; NVDA pendiente |
| H-08 | Los textos de ayuda y error deben quedar asociados al control | 1.3.1, 3.3.2 | Media | Formularios | Mantener `aria-describedby` y `aria-invalid` en `Field` | Implementado; pruebas automatizadas del componente aprobadas; NVDA pendiente |
| H-09 | Las expectativas anteriores de Retry-After no coincidían con el texto accesible estable | 4.1.3 | Media | Login, registro | Verificar por separado el aviso estable y el estado temporal | Resuelto en las pruebas actuales; `auth-429.test.tsx`: 2 pruebas aprobadas |
| H-10 | Quedan comprobaciones de accesibilidad pendientes, como completar la revisión de las pantallas no verificadas, validar el contraste con una herramienta del navegador y registrar los resultados de Lighthouse. | Validación parcial | Baja | Varias | Completar las comprobaciones pendientes y documentar sus resultados con evidencias reales. | Parcialmente completado |

 
## 13. Justificación de decisiones de diseño
 
| Decisión | Justificación (legibilidad, contraste, percepción) |
|---|---|
| **Poppins** para títulos | Letras geométricas y de trazo uniforme, con formas abiertas que se distinguen bien en tamaños grandes; da identidad a los encabezados |
| **Lato** para el texto | Familia pensada para lectura continua, con buena legibilidad en tamaños de 14 a 16 px |
| Solo pesos 400 y 700 | Diferencia clara entre texto normal y destacado, y menos archivos que descargar |
| Fuentes autoalojadas | La aplicación no depende de servicios externos y cumple una política de seguridad estricta |
| Texto `#1d3557` sobre `#f1faee` y blanco | Contraste superior a 11:1, por encima del mínimo AA y AAA |
| Rojo `#c62f3c` en acciones principales | Contraste de 5,4:1 con texto blanco; el color destaca la acción principal sin ser el único indicador (el botón tiene texto e icono) |
| Foco del buscador en `#1d3557` con 3 px | Contraste de 12,4:1; visible para personas con baja visión |
| Objetivos táctiles de al menos 40 px | Facilitan el uso en móvil y para personas con poca precisión motriz |
| Movimiento reducido respetado | Evita malestar a personas sensibles al movimiento |
 
## 14. Conclusiones

El CSS actual define foco visible en controles y placeholders con `--muted`; los ratios consignados en la sección 5 son cálculos previos, no mediciones realizadas en esta revisión.

El 2026-12-11, las pruebas dirigidas de accesibilidad y recursos locales pasaron con **25 pruebas en 4 archivos**. Incluyen comprobaciones axe de nueve pantallas y ocho estados modales; axe desactiva `color-contrast` y verifica únicamente impactos `serious` y `critical`. Las pruebas del modal y de `Field` también pasaron. Por separado, `auth-429.test.tsx` pasó **2 pruebas**. La suite completa del frontend no se ejecutó para esta actualización.

## 15. Actualización del 15/dic/2026

### 15.1 Cómo se comprobó

- **Pruebas automáticas:** suite completa del frontend, 391 pruebas aprobadas en 36 archivos. Las comprobaciones axe de las pantallas
  rechazan ahora también los avisos de impacto `moderate`.
- **Contraste:** jsdom no pinta la página ni aplica la hoja de estilos, así que la regla `color-contrast` de axe no
  puede evaluarse ahí y sigue desactivada. En su lugar, `estilos.test.ts` calcula los contrastes de la paleta
  a partir de `index.css`.
- **Navegador:** medición con Microsoft Edge automatizado, axe-core y **datos simulados**, a 320, 390, 640 y 1280 px
  (el menú, hasta 1920 px). No es una revisión manual, ni Lighthouse, ni una prueba con lector de pantalla.

### 15.2 Estado por criterio

"Automático" significa comprobado con pruebas o con la medición en Edge. Todos necesitan además la verificación
manual indicada.

| Criterio | Qué se comprobó de forma automática | Pendiente de verificación manual |
|---|---|---|
| 1.3.1 Información y relaciones | Encabezados, regiones, listas, tablas con `scope` y campos con etiqueta (axe) | NVDA |
| 1.3.5 Propósito de los campos | `autocomplete` del registro, incluidos nacimiento y usuario | — |
| 1.4.3 Contraste de texto | Pares de la paleta calculados y axe en Edge | Estados `hover` |
| 1.4.4 y 1.4.10 Zoom y reflow | Sin desborde de página a 320, 390 y 640 px con datos simulados | Zoom real al 200 % |
| 1.4.11 Contraste no textual | Bordes de campos y foco, calculados | Revisión visual |
| 2.1.1 y 2.1.2 Teclado | Pestañas con flechas, modales con ciclo de foco y `Esc`, cronograma desplazable | Recorridos completos |
| 2.2.1 Tiempo ajustable | Aviso cinco minutos antes de vencer la sesión y continuación sin perder lo escrito | Con una sesión real |
| 2.4.1 Evitar bloques | "Saltar al contenido principal" | Teclado |
| 2.4.2 Título de página | Cambia en cada pantalla | — |
| 2.4.3 Orden del foco | Va al título al cambiar de pantalla o de paso y vuelve al cerrar un diálogo | Teclado y NVDA |
| 2.4.7 y 2.4.11 Foco visible y no tapado | `scroll-padding` para las barras fijas | Teclado |
| 2.5.8 Tamaño del objetivo | Sin controles menores de 24 px en la medición | — |
| 3.3.1 y 3.3.3 Errores | Mensaje junto al campo, enlazado y con el foco en él | NVDA |
| 3.3.2 Instrucciones | Campos obligatorios indicados con texto | — |
| 3.3.4 Prevención de errores | Resumen antes de agendar y confirmación al inscribirse o cancelar | Prueba con usuarios |
| 4.1.2 Nombre, función y valor | axe y pruebas por nombre accesible | NVDA |
| 4.1.3 Mensajes de estado | Carga, vacío, error y éxito; los contadores no se anuncian cada segundo | NVDA |

### 15.3 Problemas encontrados y corregidos

| Problema | Corrección |
|---|---|
| En celular, los diálogos quedaban fuera de la pantalla y sus campos no tenían borde | Posición y estilos corregidos |
| En celular no aparecía "Cerrar sesión" y "Mis citas" se desbordaba | Botón visible y acciones en varias líneas |
| El menú quedaba recortado según el ancho y el rol | Pasa a dos filas cuando no cabe |
| Los errores de los campos se veían iguales a la ayuda | Color, peso y borde propios, además del texto |
| La ayuda y el error formaban parte del nombre del campo | Están fuera de la etiqueta, como descripción |
| En celular, los días del cronograma no coincidían con sus columnas | Encabezado y filas comparten la misma grilla |
| Las citas del cronograma no decían su día ni su hora | Están en el nombre de cada cita; el día actual dice "Hoy" |
| El mes de las citas se mostraba como "DE" | Se muestra el mes |

### 15.4 Lectura en voz alta

El botón "Leer en voz alta" usa la Web Speech API del navegador. **Es un complemento y no un lector de pantalla:**
ayuda a personas con baja visión, dislexia o dificultades de lectura, pero no reemplaza la compatibilidad con NVDA,
VoiceOver o TalkBack, que depende de los criterios anteriores.

- Está apagada al entrar por primera vez y recuerda la elección en ese navegador.
- Lee al pasar el mouse y al recibir el foco. `Esc` la detiene.
- Nunca dice contraseñas, aunque la persona elija mostrarlas.
- Si el navegador no puede hablar, el botón no aparece. La voz depende de las instaladas en el equipo.

### 15.5 Pruebas agregadas

`estilos.test.ts`, `navegacion-accesible.test.tsx`, `lectura-voz.test.tsx`, `confirmaciones.test.tsx`,
`formularios-accesibles.test.tsx`, `Welcome.test.tsx`, `cronograma-accesible.test.tsx` y `AvisoSesion.test.tsx`.

### 15.6 Limitaciones conocidas

- Los botones de hora se llaman "10:00 · Disponible" y el texto visible va en dos líneas. Una regla experimental de
  axe lo señala; el nombre contiene los mismos datos.
- La API no permite renovar la sesión: por eso el aviso pide la contraseña. Renovarla sin escribirla exige un cambio
  en el backend.
- El aviso de sesión no se alcanza con teclado mientras otro diálogo está abierto; primero hay que cerrarlo.
- La interfaz y los mensajes de la API están solo en español.
- El botón Atrás del navegador no vuelve a la pantalla anterior, porque no hay una dirección por pantalla.
