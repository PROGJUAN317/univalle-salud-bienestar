# Informe de accesibilidad: Univalle Salud y Bienestar
 

## 1. Objetivo y alcance

Registrar la revisión de accesibilidad realizada sobre el frontend mediante inspección del código y pruebas automatizadas, distinguiendo esa evidencia de las comprobaciones manuales pendientes.

Las pruebas automatizadas cubren nueve pantallas en su estado inicial, ocho estados de ventanas modales, el componente `Modal`, el componente `Field` y la ausencia de URLs HTTP(S) en los recursos locales revisados. Estas pruebas no equivalen a una auditoría visual en navegador.

**Comprobaciones manuales no realizadas:** navegación completa con teclado, lector de pantalla NVDA, zoom al 200 %, viewport de 390 px, Lighthouse y verificación de contraste con una herramienta del navegador. No se generaron capturas.

**Fuera de alcance:** el backend y los documentos descargables.
 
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
| Teclado manual | Teclado, sin mouse | No ejecutado en las pantallas de la aplicación. Hay cuatro pruebas automatizadas del componente `Modal`; no sustituyen un recorrido manual |
| Lector de pantalla | NVDA | No ejecutado |
| Zoom al 200 % | Navegador | No ejecutado |
| Vista móvil a 390 px | Herramientas de desarrollo del navegador | No ejecutada |
| Lighthouse | Chrome o Edge | No ejecutado |
| Accesibilidad automatizada | Vitest, Testing Library y `vitest-axe` | Desde `frontend/`: `npm test -- src/pages/accessibility.test.tsx src/components/modal-accessibility.test.tsx src/components/ui-field.test.tsx src/recursos-locales.test.ts`. Resultado: 25 pruebas aprobadas en 4 archivos. Las comprobaciones axe desactivan la regla `color-contrast` y filtran impactos `serious` y `critical` |
| Límite Retry-After | Vitest | Desde `frontend/`: `npm test -- src/pages/auth-429.test.tsx`. Resultado: 2 pruebas aprobadas |
| Contraste | Cálculos de luminancia relativa WCAG 2.x ya documentados en la sección 5 | No se repitió el cálculo ni se verificaron los valores con una herramienta del navegador durante esta revisión |
 
## 4. Resumen de resultados
 
| Prueba | Resultado registrado |
|---|---|
| Teclado manual por pantalla | Pendiente; no se realizó el recorrido manual |
| Teclado en `Modal` | Cuatro pruebas automatizadas pasaron; falta comprobación manual en la aplicación |
| Lector de pantalla | Pendiente; NVDA no se ejecutó |
| Zoom al 200 % | Pendiente; no se comprobó en navegador |
| Vista de 390 px | Pendiente; no se realizó comprobación visual ni se generó captura |
| Lighthouse | Pendiente; no se ejecutó la auditoría |
| Pruebas automatizadas dirigidas | 25 pruebas aprobadas en 4 archivos. Las pruebas axe excluyen contraste y verifican únicamente impactos `serious` o `critical` |
| Pruebas de Retry-After | 2 pruebas aprobadas en `auth-429.test.tsx` |
| Contraste de la paleta | Se conservan los cálculos previamente documentados en la sección 5; no se verificaron con una herramienta del navegador durante esta revisión |

No se ejecutó la suite completa del frontend para esta actualización; por tanto, aquí no se informa un resultado de suite completa.
 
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
| Grilla semanal (S3) | En `frontend/src/pages/citas/ScheduleGrid.tsx` el código presenta lunes a sábado y las horas de 10:00 a 19:00. Inspección de código; no se ejecutó una prueba funcional específica de esos valores | Alcance S3 |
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

No se realizó un recorrido manual con teclado en las pantallas de la aplicación. Por ello, las celdas indican **No verificado** y no deben interpretarse como resultados de cumplimiento o incumplimiento. La regla de foco visible se inspeccionó en CSS; esa inspección no demuestra el orden ni la operabilidad durante la navegación.

| Pantalla | Se llega a todo con Tab | Orden lógico | Foco visible | Se opera con Enter/Espacio | Observaciones | Captura |
|---|---|---|---|---|---|---|
| Inicio de sesión | No verificado | No verificado | Regla presente en CSS; no verificado al navegar | No verificado | Recorrido manual pendiente | No generada |
| Registro | No verificado | No verificado | Regla presente en CSS; no verificado al navegar | No verificado | Recorrido manual pendiente | No generada |
| Inicio del paciente | No verificado | No verificado | Regla presente en CSS; no verificado al navegar | No verificado | Recorrido manual pendiente | No generada |
| Agendar cita (4 pasos) | No verificado | No verificado | Regla presente en CSS; no verificado al navegar | No verificado | Recorrido manual pendiente | No generada |
| Mis citas | No verificado | No verificado | Regla presente en CSS; no verificado al navegar | No verificado | Recorrido manual pendiente | No generada |
| Eventos | No verificado | No verificado | Regla presente en CSS; no verificado al navegar | No verificado | Recorrido manual pendiente | No generada |
| Agenda del profesional | No verificado | No verificado | Regla presente en CSS; no verificado al navegar | No verificado | Recorrido manual pendiente | No generada |
| Panel del administrador | No verificado | No verificado | Regla presente en CSS; no verificado al navegar | No verificado | Recorrido manual pendiente | No generada |
| Usuarios (tabla y buscador) | No verificado | No verificado | Regla presente en CSS; no verificado al navegar | No verificado | Recorrido manual pendiente | No generada |
 
### Ventanas modales
 
| Comprobación | Resultado | Observaciones |
|---|---|---|
| El foco entra al modal al abrirlo | 1 prueba automatizada pasó | Falta comprobar manualmente el modal en la aplicación |
| El foco no escapa al fondo mientras está abierto | 2 pruebas automatizadas de ciclo Tab/Shift+Tab pasaron | Falta recorrer los modales reales con teclado |
| **Esc** cierra el modal | 1 prueba automatizada pasó | Falta comprobar manualmente el modal en la aplicación |
| El foco vuelve al botón que lo abrió | La prueba automatizada de Escape verifica también el retorno del foco | Falta comprobar manualmente en la aplicación |
 
## 7. Prueba con lector de pantalla

No se ejecutó NVDA. Las observaciones siguientes describen atributos y estructura inspeccionados en el código, no resultados de lectura con tecnología asistiva.
 
| Comprobación | Resultado | Observaciones |
|---|---|---|
| Cada campo se anuncia con su etiqueta | Estructura de etiqueta presente en `Field`; lectura no comprobada | `Field` envuelve el control y su texto en un `<label>`. No se comprobó cada pantalla con NVDA |
| Los textos de ayuda se leen junto al campo | Asociación `aria-describedby` comprobada por pruebas automatizadas; lectura no comprobada | Las pruebas de `Field` verifican la asociación de ayuda/error y `aria-invalid`; NVDA está pendiente |
| Los errores del servidor se anuncian al aparecer | El código usa `role="alert"` en errores; anuncio no comprobado | No se realizó una prueba con NVDA |
| Los botones con solo icono tienen nombre | Hay `aria-label` en los controles de semana y cierre de detalle de `ScheduleGrid`; anuncio no comprobado | No se realizó una prueba con NVDA |
| Los encabezados permiten navegar la pantalla | No comprobado con NVDA | La prueba automatizada no verifica navegación por encabezados |
| La tabla de usuarios se lee con sus encabezados | No aplica a la pantalla actual | `Usuarios` muestra un aviso de función pendiente; no hay una tabla de usuarios implementada en esa pantalla |
| Los estados (cargando, vacío, error) se anuncian | No comprobado con NVDA | En el código, carga usa `role="status"` y `aria-busy="true"`; error usa `role="alert"`. `EstadoVacio` no define una región ARIA viva. No se realizó una prueba con lector de pantalla |
 
## 8. Zoom al 200 % y vista móvil
 
| Pantalla | 200 % en escritorio | 390 px | Observaciones | Captura |
|---|---|---|---|---|
| Inicio de sesión | No comprobado | No comprobado | Revisión visual pendiente | No generada |
| Registro | No comprobado | No comprobado | Revisión visual pendiente | No generada |
| Agendar cita | No comprobado | No comprobado | Revisión visual pendiente | No generada |
| Agenda del profesional | No comprobado | No comprobado | Revisión visual pendiente | No generada |
| Gestión de usuarios | No comprobado | No comprobado | La pantalla actual presenta un aviso; no una tabla | No generada |
 
El CSS establece breakpoints responsive y desplazamiento horizontal en `.week-grid` y `.table-wrap`; la tabla tiene un ancho mínimo declarado de 680 px. Estas reglas describen la implementación, pero no prueban que a 390 px el desplazamiento quede limitado al contenedor ni que la página no se desborde. No se realizó la comprobación visual en navegador y no se generaron capturas.
 
## 9. Lighthouse
 
| Pantalla | Dispositivo | Puntaje de accesibilidad (antes) | Puntaje (después) | Captura |
|---|---|---|---|---|
| Inicio de sesión | Escritorio | No ejecutado | No ejecutado | No disponible |
| Inicio de sesión | Móvil | No ejecutado | No ejecutado | No disponible |
| Registro | Escritorio | No ejecutado | No ejecutado | No disponible |
| Pantalla interna (por ejemplo, Mis citas) | Escritorio | No ejecutado | No ejecutado | No disponible |
 
No se obtuvieron resultados de Lighthouse: la herramienta no se ejecutó y no hay auditorías fallidas ni correcciones que registrar.
 
## 10. Hallazgos y plan de corrección
 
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
| H-10 | No hay resultados manuales de NVDA, zoom al 200 %, Lighthouse ni capturas móviles/contraste | Validación pendiente | Baja | Varias | Ejecutar las comprobaciones de las secciones 3 y 6–9 y adjuntar evidencias reales | Pendiente de ejecución |

 
## 11. Justificación de decisiones de diseño
 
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
 
## 12. Conclusiones

La inspección de `ScheduleGrid.tsx` muestra una grilla de lunes a sábado, de 10:00 a 19:00; no se ejecutó una prueba funcional específica para esos valores. El CSS actual define foco visible en controles y placeholders con `--muted`; los ratios consignados en la sección 5 son cálculos previos, no mediciones realizadas en esta revisión.

El 2026-12-11, las pruebas dirigidas de accesibilidad y recursos locales pasaron con **25 pruebas en 4 archivos**. Incluyen comprobaciones axe de nueve pantallas y ocho estados modales; axe desactiva `color-contrast` y verifica únicamente impactos `serious` y `critical`. Las pruebas del modal y de `Field` también pasaron. Por separado, `auth-429.test.tsx` pasó **2 pruebas**. La suite completa del frontend no se ejecutó para esta actualización.

No se realizaron pruebas manuales de teclado, NVDA, zoom al 200 %, viewport a 390 px, Lighthouse ni contraste con herramienta del navegador. No se generaron capturas. Esas validaciones siguen pendientes y no se presentan aquí como resultados obtenidos.
 
## 13. Anexo: evidencias
 
No se generaron capturas para esta revisión. Las comprobaciones automatizadas se documentan con sus comandos y archivos de prueba; las salidas de terminal no se guardaron como archivos.
 
| N.º | Descripción | Archivo |
|---|---|---|
| 1 | Lighthouse: no ejecutado; sin reporte ni captura | No disponible |
| 2 | Zoom al 200 %: no comprobado; sin captura | No disponible |
| 3 | Viewport a 390 px: no comprobado; sin captura | No disponible |
| 4 | Selector de contraste del navegador: no utilizado; sin captura | No disponible |
| 5 | Pruebas dirigidas: `npm test -- src/pages/accessibility.test.tsx src/components/modal-accessibility.test.tsx src/components/ui-field.test.tsx src/recursos-locales.test.ts` — 25 pruebas aprobadas en 4 archivos; salida de terminal no guardada | `frontend/src/pages/accessibility.test.tsx`, `frontend/src/components/modal-accessibility.test.tsx`, `frontend/src/components/ui-field.test.tsx`, `frontend/src/recursos-locales.test.ts` |
| 6 | Retry-After: `npm test -- src/pages/auth-429.test.tsx` — 2 pruebas aprobadas; salida de terminal no guardada | `frontend/src/pages/auth-429.test.tsx` |
| 7 | Inspección de código S3: la grilla muestra lunes a sábado y horas de 10:00 a 19:00; no se ejecutó prueba funcional específica | `frontend/src/pages/citas/ScheduleGrid.tsx` |
| 8 | Suite completa del frontend: no ejecutada para esta actualización | No disponible |
 