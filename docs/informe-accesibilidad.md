# Informe de accesibilidad: Univalle Salud y Bienestar
 

## 1. Objetivo y alcance
 
Comprobar que la aplicación puede ser usada por personas con discapacidades visuales, motrices y cognitivas, y dejar evidencia de lo revisado, de lo que se corrigió y de lo que queda pendiente.
 
**Pantallas evaluadas:** inicio de sesión, registro, inicio del paciente, agendar cita (4 pasos), mis citas, eventos, agenda del profesional, panel del administrador, usuarios (tabla y buscador) y ventanas modales.
 
**Fuera de alcance:** el backend y los documentos descargables. Algunas pantallas usan datos de ejemplo mientras se conectan al servidor; se evaluó su estructura y estilo, no los datos.
 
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
| Teclado | Solo teclado, sin mouse | Recorrer cada pantalla con **Tab** y **Shift + Tab**, activar con **Enter** y **Espacio**, cerrar modales con **Esc** |
| Lector de pantalla | NVDA (gratuito) | Navegar por encabezados (**H**), campos (**F**), botones (**B**) y regiones (**D**); escuchar cómo se anuncian etiquetas, errores y avisos |
| Zoom al 200 % | Navegador | **Ctrl + +** hasta 200 % en una ventana de 1280 px, revisando que no se pierda contenido ni función |
| Vista móvil | Herramientas de desarrollo | **F12**, luego **Ctrl + Shift + M**, ancho de 390 px |
| Lighthouse | Pestaña Lighthouse de Chrome o Edge | Categoría *Accessibility*, modo escritorio y móvil |
| Automática | `vitest-axe` (incluido en el proyecto) | Pruebas dirigidas y suite completa con `npm test` desde `frontend/`; los resultados reales se registran en la sección 4 |
| Contraste | Fórmula WCAG 2.x aplicada a la paleta | Ver sección 5; verificado además con el selector de color de las herramientas de desarrollo **[COMPLETAR: confirmar]** |
 
## 4. Resumen de resultados
 
| Prueba | Estado inicial | Estado tras correcciones (S4) |
|---|---|---|
| Teclado | **[COMPLETAR]** | Parcial: 4 pruebas automatizadas del componente `Modal` pasaron; la comprobación manual por pantalla sigue pendiente |
| Lector de pantalla | **[COMPLETAR]** | **[COMPLETAR]** |
| Zoom al 200 % | **[COMPLETAR]** | **[COMPLETAR]** |
| Vista de 390 px | **[COMPLETAR]** | Pendiente de comprobación visual y captura; el CSS configura scroll interno para la grilla y la tabla |
| Lighthouse (promedio de accesibilidad) | **[COMPLETAR]** | **[COMPLETAR]** |
| axe (`npm test`) | **[COMPLETAR]** | Prueba dirigida: 19 pruebas en 4 archivos pasaron. Suite completa: 48 pasaron y 2 fallaron en `auth-429.test.tsx`; el contraste está desactivado y se comprueban solo impactos serious/critical |
| Contraste de la paleta | Cálculos registrados en sección 5; confirmación con herramienta pendiente | **[COMPLETAR]** |
 
## 5. Revisión del código y la paleta
 
### 5.1 Aspectos que ya cumplen
 
| Aspecto | Evidencia en el código | Criterio |
|---|---|---|
| Idioma declarado | `<html lang="es">` en `index.html` | 3.1.1 |
| Zoom permitido | La etiqueta `viewport` no bloquea el escalado | 1.4.4 |
| Título de página descriptivo | `nexo UV · Salud y Bienestar` | 2.4.2 |
| Foco con regla global | `:focus-visible` definido para botones, campos, listas y áreas de texto | 2.4.7 |
| Foco del buscador de usuarios | Anillo de 3 px en color `#1d3557` (contraste de 12,4:1), agregado en la tarea S1 | 2.4.7, 1.4.11 |
| Respeto por el movimiento reducido | Bloque `prefers-reduced-motion` que desactiva animaciones y transiciones | Buena práctica |
| Objetivos táctiles amplios | Botones, pestañas y navegación entre 40 y 58 px de alto (el mínimo AA es 24 px) | 2.5.8 |
| Diseño adaptable | Puntos de quiebre a 1000 px y 760 px, con navegación inferior en móvil | 1.4.10 |
| Grilla semanal (S3) | En `frontend/src/pages/citas/ScheduleGrid.tsx` el código presenta lunes a sábado y las horas de 10:00 a 19:00. Inspección de código; no se ejecutó una prueba funcional específica de esos valores | Alcance S3 |
| Foco de modal (S4) | `Modal` enfoca al abrir, cicla Tab/Shift+Tab, cierra con Escape y restaura el foco; 4 pruebas automatizadas pasaron | 2.1.2, 2.4.3 |
| Ayuda y error de campo (S4) | `Field` enlaza ayuda/error con `aria-describedby` y marca errores con `aria-invalid`; las pruebas del componente y la asociación del error de documento en Login pasaron en la ejecución dirigida | 1.3.1, 3.3.1, 3.3.2 |
| Avisos (S4) | Los avisos usan `role="status"` o `role="alert"`. El aviso accesible del contador 429 es estable y el contador visual está oculto a lectores de pantalla; dos expectativas de pruebas 429 aún no coinciden con este comportamiento | 4.1.3 |
| Fuentes propias | Poppins y Lato autoalojadas con `@fontsource`; no dependen de servicios externos | Disponibilidad |
| Texto de error legible | `#a51f2b` sobre blanco, 7,4:1 | 1.4.3 |
 
### 5.2 Contraste de la paleta
 
Los valores se calcularon con la fórmula de luminancia relativa de WCAG 2.x. El mínimo es **4,5:1** para texto normal y **3:1** para elementos de interfaz.
 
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
| Texto de ayuda dentro de campos (*placeholder*) | `#7d8998` / `#ffffff` | 3,6:1 | **No cumple** (mínimo 4,5:1) |
| Borde de tarjetas y botones de elección | `#a8dadc` / `#ffffff` | 1,5:1 | **No cumple** como límite de un control (mínimo 3:1) |
| Anillo de foco global | `rgba(91, 141, 239, .38)` sobre blanco, equivale a `#c1d4f9` | 1,5:1 | **No cumple** (mínimo 3:1) |
| Anillo de foco del buscador (S1) | `#1d3557` / `#ffffff` | 12,4:1 | Cumple |
 
> **[COMPLETAR]** Agrega una captura de la herramienta de contraste del navegador para al menos dos de las combinaciones anteriores (una que cumple y una que no).
 
## 6. Prueba de teclado
 
Marca **Cumple**, **Parcial** o **No cumple** y describe lo observado.
 
| Pantalla | Se llega a todo con Tab | Orden lógico | Foco visible | Se opera con Enter/Espacio | Observaciones | Captura |
|---|---|---|---|---|---|---|
| Inicio de sesión | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Registro | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Inicio del paciente | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Agendar cita (4 pasos) | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Mis citas | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Eventos | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Agenda del profesional | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Panel del administrador | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Usuarios (tabla y buscador) | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
 
### Ventanas modales
 
| Comprobación | Resultado | Observaciones |
|---|---|---|
| El foco entra al modal al abrirlo | 1 prueba automatizada pasó | Falta comprobar manualmente en la aplicación |
| El foco no escapa al fondo mientras está abierto | 2 pruebas automatizadas de ciclo Tab/Shift+Tab pasaron | Falta recorrer los modales reales con teclado |
| **Esc** cierra el modal | 1 prueba automatizada pasó | Falta comprobar manualmente en la aplicación |
| El foco vuelve al botón que lo abrió | Probado junto con Escape; la prueba automatizada pasó | Falta comprobar manualmente en la aplicación |
 
## 7. Prueba con lector de pantalla
 
| Comprobación | Resultado | Observaciones |
|---|---|---|
| Cada campo se anuncia con su etiqueta | **[COMPLETAR]** | **[COMPLETAR]** |
| Los textos de ayuda se leen junto al campo | Asociación con `aria-describedby` verificada por pruebas automatizadas; lectura con NVDA pendiente | **[COMPLETAR]** |
| Los errores del servidor se anuncian al aparecer | El código usa `role="alert"` para errores; comprobación con NVDA pendiente | **[COMPLETAR]** |
| Los botones con solo icono tienen nombre | Los controles de semana y cierre de consulta en `ScheduleGrid` tienen `aria-label`; comprobación con NVDA pendiente | **[COMPLETAR]** |
| Los encabezados permiten navegar la pantalla | **[COMPLETAR]** | **[COMPLETAR]** |
| La tabla de usuarios se lee con sus encabezados | **[COMPLETAR]** | **[COMPLETAR]** |
| Los estados (cargando, vacío, error) se anuncian | Pendiente de comprobación con NVDA | En el código, carga usa `role="status"` y `aria-busy="true"`; error usa `role="alert"`. El estado vacío no tiene una región ARIA de anuncio dinámico. No se realizó una prueba con lector de pantalla. |
 
## 8. Zoom al 200 % y vista móvil
 
| Pantalla | 200 % en escritorio | 390 px | Observaciones | Captura |
|---|---|---|---|---|
| Inicio de sesión | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Registro | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Agendar cita | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Agenda del profesional | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Usuarios (tabla) | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
 
La tabla de usuarios tiene un ancho mínimo de 680 px dentro de `.table-wrap` con desplazamiento horizontal. La grilla semanal tiene contenido ancho dentro de `.week-grid`, también con `overflow-x: auto`. A 390 px el desplazamiento debe quedar dentro del contenedor y no mover toda la página. La comprobación visual no se pudo realizar porque `http://localhost:5173` rechazó la conexión; no hay captura. **[COMPLETAR: confirmar con captura]**
 
## 9. Lighthouse
 
| Pantalla | Dispositivo | Puntaje de accesibilidad (antes) | Puntaje (después) | Captura |
|---|---|---|---|---|
| Inicio de sesión | Escritorio | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Inicio de sesión | Móvil | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Registro | Escritorio | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
| Pantalla interna (por ejemplo, Mis citas) | Escritorio | **[COMPLETAR]** | **[COMPLETAR]** | **[COMPLETAR]** |
 
Auditorías que Lighthouse marque como fallidas y su corrección: **[COMPLETAR]**.
 
## 10. Hallazgos y plan de corrección
 
Severidad: **Alta** (impide o dificulta usar la aplicación), **Media** (genera molestia o riesgo), **Baja** (mejora recomendada).
 
| ID | Hallazgo | Criterio | Severidad | Pantallas | Corrección propuesta | Estado |
|---|---|---|---|---|---|---|
| H-01 | El anillo de foco global tiene un contraste de aproximadamente 1,5:1 contra el fondo | 2.4.7, 1.4.11 | Alta | Todas | Usar un color oscuro (`var(--ink)`) en la regla global `:focus-visible`, como ya se hizo en el buscador | Pendiente (S4) |
| H-02 | El texto de ayuda dentro de los campos (*placeholder*) tiene 3,6:1 | 1.4.3 | Media | Formularios | Oscurecerlo a `#566881` (5,7:1) | Pendiente (S4) |
| H-03 | Los bordes de tarjetas y botones de elección (`#a8dadc`) tienen 1,5:1 y son lo único que delimita el control | 1.4.11 | Media | Agendar cita, eventos, pestañas | Usar `var(--blue)` (4,6:1) en bordes de componentes interactivos y dejar `--line` solo para divisores decorativos | Pendiente (S4) |
| H-04 | Hay textos de 9 a 11 px (etiquetas de la agenda, notas del asistente, subtítulos de la cuenta, tablas) | 1.4.4 | Baja | Varias | Subir el mínimo a 12 px | Pendiente (S4) |
| H-05 | La tabla de usuarios y la grilla semanal tienen contenido más ancho que el viewport móvil; el CSS prevé scroll interno, pero no se ha confirmado que la página no desborde a 390 px | 1.4.10 | Media | Usuarios, agenda del profesional | Comprobar ambas pantallas a 390 px y guardar captura; corregir CSS solo si la página completa se desborda | Pendiente de comprobación visual (S4) |
| H-06 | Los modales deben mover el foco al abrirse y devolverlo al cerrarse | 2.1.2, 2.4.3 | Alta | Modales | Gestionar el foco y cerrar con **Esc** | Implementado; 4 pruebas automatizadas pasaron; falta comprobación manual (S4) |
| H-07 | Los avisos deben anunciarse sin mover el foco; el contador 429 no debe anunciar cada segundo | 4.1.3 | Media | Login, registro, varias | Usar regiones `status`/`alert` y mantener estable el aviso accesible del contador | Implementado en código; 2 expectativas de pruebas 429 fallan por esperar el texto anterior; NVDA pendiente (S4) |
| H-08 | Los textos de ayuda y los errores de cada campo deben asociarse al control | 1.3.1, 3.3.2 | Media | Formularios | Asociarlos con `aria-describedby` y marcar errores con `aria-invalid` | Implementado en `Field`; pruebas dirigidas pasaron; comprobación con NVDA pendiente (S4) |
| H-09 | Las pruebas de Retry-After esperan el contador cambiante dentro de `role="status"`, mientras la interfaz presenta un aviso estable y un contador visual oculto a lectores de pantalla | 4.1.3 | Media | Login, registro | Actualizar las expectativas para verificar por separado el aviso estable y el contador visible | Pendiente; 2 pruebas fallan en `auth-429.test.tsx` |
| H-10 | No se han obtenido resultados manuales de NVDA, zoom al 200 %, Lighthouse ni capturas móviles/contraste | Validación pendiente | Baja | Varias | Ejecutar las comprobaciones de las secciones 3, 6–9 y adjuntar evidencias reales | Pendiente de ejecución |

 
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
 
En S3, la inspección del código confirma que la grilla semanal presenta lunes a sábado y horas de 10:00 a 19:00; no se ejecutó una prueba funcional específica para esos valores. En S4, el foco del modal y la asociación de ayudas/errores tienen pruebas automatizadas; la ejecución dirigida pasó 19 pruebas en 4 archivos. `npm run typecheck` también pasó.

La ejecución más reciente de la suite completa (`npm test`) tuvo 48 pruebas aprobadas y 2 fallidas, ambas en `auth-429.test.tsx`, porque las expectativas aún buscan el mensaje dinámico anterior en `role="status"`. No se reporta la suite completa como aprobada. Las pruebas axe desactivan contraste y solo comprueban impactos serious o critical. No se presentan resultados de NVDA, navegación manual completa, zoom, vista real a 390 px, Lighthouse ni capturas; esas comprobaciones siguen pendientes.

Actualización posterior (2026-12-08): tras actualizar las expectativas de Retry-After, la suite completa pasó con 50 pruebas en 12 archivos antes de añadir las pruebas axe de modales. En esta tarea, `npm test -- src/pages/accessibility.test.tsx` pasó con 17 pruebas: 9 pantallas en su estado inicial y 8 estados de modal abiertos. `npm run typecheck` también pasó. La prueba axe mantiene desactivada la regla de contraste y comprueba únicamente impactos serious o critical. La suite completa no se volvió a ejecutar después de añadir estos 8 casos.
 
## 13. Anexo: evidencias
 
Guarda las capturas con nombres claros y enlázalas aquí.
 
| N.º | Descripción | Archivo |
|---|---|---|
| 1 | Reporte de Lighthouse del inicio de sesión (antes) | **[COMPLETAR]** |
| 2 | Reporte de Lighthouse del inicio de sesión (después) | **[COMPLETAR]** |
| 3 | Foco visible en el buscador de usuarios | **[COMPLETAR]** |
| 4 | Pantalla al 200 % de zoom | **[COMPLETAR]** |
| 5 | Pantalla a 390 px | **[COMPLETAR]** |
| 6 | Selector de contraste del navegador | **[COMPLETAR]** |
| 7 | Pruebas dirigidas: `npm test -- src/pages/auth-forms.test.tsx src/pages/accessibility.test.tsx src/components/modal-accessibility.test.tsx src/components/ui-field.test.tsx` — 19 pruebas aprobadas en 4 archivos; axe excluye contraste y filtra serious/critical. Salida no guardada como archivo | Registro de ejecución en terminal (2026-12-08) |
| 8 | Suite completa: `npm test` — 48 aprobadas y 2 fallidas en `auth-429.test.tsx`; `npm run typecheck` — aprobado. Salidas no guardadas como archivos | Registro de ejecución en terminal (2026-12-08) |
| 9 | Evidencia de código S3: grilla semanal de lunes a sábado, 10:00–19:00 | `frontend/src/pages/citas/ScheduleGrid.tsx` |
| 10 | Pruebas axe de `npm test -- src/pages/accessibility.test.tsx` — 17 pruebas aprobadas: 9 pantallas iniciales y 8 estados modales abiertos; `npm run typecheck` — aprobado. Axe excluye contraste y filtra impactos serious/critical. La suite completa no se ejecutó después de esta ampliación | Registro de ejecución en terminal (2026-12-08) |
 