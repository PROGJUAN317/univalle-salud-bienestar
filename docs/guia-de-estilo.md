## 1. Propósito y fuente de verdad

Esta guía describe la identidad visual y los patrones de interfaz que están implementados en el frontend de Nexo UV. Su propósito es facilitar que el equipo mantenga una presentación coherente al construir o ajustar pantallas, sin definir estilos nuevos que no existan en el proyecto.

Los valores de color, tipografía, espaciado, bordes y adaptación responsive se documentan a partir de `frontend/src/index.css`. Los componentes compartidos y su estructura se contrastan con `frontend/src/components/ui.tsx` y `frontend/src/components/AppShell.tsx`; el símbolo de marca corresponde a `frontend/public/assets/bc385.svg`.

La guía refleja el código revisado y no sustituye la comprobación visual ni las pruebas de accesibilidad. Cuando un valor o comportamiento no está definido o verificado, se indicará como tal en lugar de inferirlo.

## 2. Identidad de marca

### Símbolo y logotipo

El símbolo usado por la interfaz es el SVG `frontend/public/assets/bc385.svg`. El archivo define el color del símbolo como `#5B8DEF`. El componente `Logo` de `frontend/src/components/ui.tsx` muestra ese símbolo junto al nombre “nexo” y las letras “UV”; en modo compacto oculta el texto y conserva el símbolo.

En el estilo base, `.logo` usa una separación de 9 px entre símbolo y texto; la imagen mide 54 × 62 px. El nombre “nexo” se compone en Poppins a 42 px y color `#514566`, con la letra “x” en `#8063A1`; “UV” usa `--green` (`#3D6E63`) a 15 px. El modo compacto reduce la imagen a 38 × 44 px. La hoja de estilos define tamaños alternos para encabezados y móvil, por lo que las medidas base no son universales.

### Nombre y eslogan

La marca que aparece junto al símbolo se escribe “nexo UV”. El título del documento HTML es “nexo UV · Salud y Bienestar”. No se encontró un eslogan formal en los archivos revisados. “Pregúntale a Nexo” aparece como texto del botón del asistente, no como eslogan.

El código no especifica área de protección, tamaño mínimo de reproducción ni reglas para fondos alternos; esta guía no los fija.

## 3. Tipografía

El frontend importa localmente Poppins y Lato en pesos 400 y 700 desde `@fontsource`. La tipografía base del documento es Lato, sans-serif, a 16 px. Los controles de formulario heredan la tipografía del documento.

| Uso observado | Familia | Tamaño y estilo declarado |
|---|---|---|
| Texto general | Lato | 16 px; peso normal por defecto |
| `h1` | Poppins | 40 px; line-height 1.13 |
| `h2` | Poppins | 28 px; line-height 1.2 |
| `h3` | Poppins | 20 px; line-height 1.3 |
| Texto de ceja (`.eyebrow`) | Lato heredada | 13 px, peso 700, mayúsculas y espaciado de letras `.12em` |
| Texto del logotipo “nexo” | Poppins | 42 px en el estilo base; las variantes del logo se documentan en la sección 2 |

En pantallas de hasta 760 px, el CSS reduce `h1` a 32 px y `h2` a 24 px; además, reglas específicas fijan `h1` de 30 px en la tarjeta de autenticación y en la bienvenida. Estos son tamaños observados, no una escala tipográfica añadida por la guía. Las reglas base de encabezados no asignan un peso de fuente explícito.

## 4. Paleta de colores y contrastes documentados

Los tokens siguientes están declarados en `:root` de `frontend/src/index.css`. Los usos se describen según las reglas CSS revisadas; no se asigna un uso normativo a tokens que solo están definidos.

| Token o color | Valor | Uso observado |
|---|---|---|
| `--cream` | `#F1FAEE` | Fondo general y fondos suaves |
| `--paper` | `#FFFFFF` | Fondo de los estados de carga y sesión terminada; varias tarjetas usan blanco literal en CSS |
| `--ink` | `#1D3557` | Texto principal y anillo global de foco |
| `--muted` | `#566881` | Texto secundario, ayuda y placeholders |
| `--line` | `#A8DADC` | Bordes y separadores |
| `--blue` | `#457B9D` | Bordes de campos y controles, botones secundarios |
| `--squirrel` | `#5B8DEF` | Símbolo SVG de marca y acentos de selección |
| `--red` | `#C62F3C` | Acciones principales y cejas; los mensajes de error usan el color literal `#A51F2B` |
| `--red-brand` | `#E63946` | Token definido; no se le asigna aquí un uso adicional |
| `--green` | `#3D6E63` | Letras “UV” del logotipo |
| Colores del wordmark | `#514566`, `#8063A1` | Texto “nexo” y letra “x” del logotipo |

El informe de accesibilidad contiene los siguientes contrastes calculados para pares de colores que siguen correspondiendo a la hoja CSS actual:

| Primer plano / fondo | Contraste registrado | Uso relacionado |
|---|---:|---|
| `#1D3557` / `#FFFFFF` | 12,4:1 | Texto principal y foco sobre blanco |
| `#1D3557` / `#F1FAEE` | 11,6:1 | Texto principal y foco sobre el fondo |
| `#566881` / `#FFFFFF` | 5,7:1 | Texto secundario y placeholder sobre blanco |
| `#566881` / `#F1FAEE` | 5,3:1 | Texto secundario sobre el fondo |
| `#FFFFFF` / `#C62F3C` | 5,4:1 | Texto blanco en botón principal rojo |
| `#457B9D` / `#FFFFFF` | 4,6:1 | Borde azul de campos y controles sobre blanco |
| `#A8DADC` / `#FFFFFF` | 1,5:1 | Bordes/separadores claros sobre blanco; no usar este dato para afirmar que un límite interactivo cumple contraste |

Estos valores se transcriben de los cálculos ya incluidos en `docs/informe-accesibilidad.md`; no se midieron de nuevo con una herramienta de contraste del navegador. Los otros colores enumerados no tienen aquí una relación de contraste documentada. Las pruebas axe desactivan la comprobación de contraste porque jsdom no pinta la página; `frontend/src/estilos.test.ts` calcula los pares principales a partir de `index.css`.

## 5. Espaciado, radios y adaptación responsive

### Espaciado y contenedores

El CSS no define una escala formal de espaciado. Usa valores contextuales; algunos ejemplos observados son el `gap` de 7 px en `.field`, 17 px en `.form-grid`, 21 px entre filas y 24 px entre columnas en `.two-col`, y padding de 28 px en `.surface`. En `.content`, el padding base es 54 px arriba y 80 px abajo; hasta 760 px cambia a 28 px arriba y 26 px abajo.

El ancho máximo de `.content` es 1180 px. Otros contenedores tienen límites propios: `.auth-card` hasta 560 px y `.register-wrap` hasta 1100 px. Son dimensiones de los selectores actuales, no reglas universales para componentes nuevos.

### Bordes y radios

El token `--radius` vale 16 px y se utiliza, por ejemplo, en superficies. Otros componentes declaran radios propios: botones de acción 10 px, campos 10 px, tarjetas de elección 12 px y tarjetas de bienvenida 20 px. La hoja no establece una escala única de radios.

### Adaptación responsive

Los breakpoints principales son 1300, 1000 y 760 px. Hasta 1300 px, la navegación superior pasa a una segunda fila; con menús de más de seis opciones (profesional y administrador) lo hace desde 1900 px. Hasta 1000 px, el layout profesional pasa a una columna. Hasta 760 px, se activa la navegación inferior, se apilan varias grillas y se ajustan paddings y tamaños de texto.

`.week-grid` usa las mismas columnas para el encabezado y las filas, con un mínimo de 105 px por día, y se desplaza dentro de su recuadro; `.table-wrap` también habilita desplazamiento horizontal y la tabla tiene ancho mínimo de 680 px. Estas reglas describen el CSS: no demuestran por sí solas que la página no se desborde en un dispositivo. La verificación visual y las capturas a 390 px siguen pendientes.

## 6. Componentes de interfaz

### Botones

La clase `.btn` establece una altura mínima de 46 px, padding horizontal de 19 px, radio de 10 px y espacio de 8 px entre contenido e icono. Las variantes observadas son:

- `.btn.primary`: fondo `--red` y texto blanco.
- `.btn.secondary`: fondo blanco, borde `--blue` y texto `--ink`.
- `.btn.text-danger`: texto `--red` sobre fondo transparente.
- `.btn.full`: ocupa el ancho disponible y añade margen superior.

Los botones con `.icon-button` tienen un área de 44 × 44 px y forma circular. Los estilos de hover/active transforman ligeramente botones; los botones deshabilitados reducen opacidad y usan cursor `not-allowed`. El CSS reduce la duración de animaciones y transiciones cuando el usuario prefiere movimiento reducido.

### Campos

`.field` presenta sus elementos en una cuadrícula con separación de 7 px. La etiqueta usa 14 px y peso 700. Inputs, selects y textareas tienen altura mínima de 50 px, padding horizontal de 14 px, borde `--blue`, radio de 10 px y fondo blanco. El textarea tiene altura mínima de 100 px y permite redimensionarse verticalmente.

Los controles usan texto de 16 px. Un campo con error lleva borde de 2 px y mensaje en negrita, ambos en `#A51F2B`. Los formularios indican con texto qué campos son obligatorios. Para contraseñas se usa `CampoContrasena`, que incluye el botón "Mostrar".

El componente compartido `Field` muestra texto de ayuda o error, fuera de la etiqueta para que no forme parte del nombre del campo. Cuando existe error, el componente lo enlaza al control mediante `aria-describedby`, marca el campo inválido y presenta el mensaje con `role="alert"`.

### Superficies y tarjetas

`.surface` usa fondo blanco, borde `--line`, radio `--radius` (16 px) y padding de 28 px. Variantes específicas de tarjetas pueden definir sus propios bordes, radios y padding; por ejemplo, `.quick-card` usa borde `--blue`, radio de 14 px y padding de 20 px. No hay un único estilo de tarjeta para todas las pantallas.

### Navegación

La navegación se compone de `.top-nav` para el encabezado y `.bottom-nav` para pantallas de hasta 760 px. Ambas se renderizan como elementos `<nav>` con etiquetas accesibles por rol. La navegación inferior es fija, permite desplazamiento horizontal y tiene una altura mínima de 70 px; sus botones tienen altura mínima de 58 px.

### Ventanas modales

El componente `Modal` usa un diálogo modal etiquetado por su título. La superficie tiene ancho máximo de 600 px, scroll vertical si excede su alto disponible, radio de 16 px y padding de 26 px; en móvil el padding cambia a 22 px arriba/abajo y 18 px a los lados.

## 7. Estados y mensajes accesibles

### Estados de interfaz

- `EstadoCarga` se presenta como `role="status"` y `aria-busy="true"`.
- `EstadoVacio` muestra un mensaje con `role="status"` y, opcionalmente, un título y un botón con el siguiente paso.
- `EstadoError` presenta el mensaje con `role="alert"` e incluye una acción para reintentar.
- `EstadoSesionTerminada` presenta el mensaje de sesión con `role="alert"`.

El anuncio del estado vacío está pendiente de comprobar con NVDA.

### Avisos y errores de formularios

Los avisos de estado usan `role="status"`; los mensajes que requieren atención inmediata usan `role="alert"`. Los errores asociados a campos se identifican con `aria-invalid` y se vinculan mediante `aria-describedby`. En el límite 429 de Login y registro, el texto accesible de espera permanece estable en `role="status"`; el contador de segundos se presenta visualmente con `aria-hidden="true"` para evitar anunciar cada actualización.

### Lectura en voz alta

`BotonLecturaVoz` aparece en el encabezado de todas las pantallas. Usa los iconos `voz` y `silencio`; donde no hay espacio se oculta el texto, pero el botón conserva su nombre. Activo, usa fondo `--ink` y texto blanco. Es un complemento para leer textos y **no reemplaza** la compatibilidad con lectores de pantalla: todo control nuevo necesita igualmente su nombre accesible. Es la única función que usa `localStorage`, solo para recordar esa preferencia.

### Confirmaciones

Las acciones que ocupan o liberan un cupo, o que cancelan algo, muestran antes un resumen y permiten volver.

### Teclado en ventanas modales

El componente `Modal` enfoca el primer control al abrirse, mantiene Tab y Shift+Tab dentro del diálogo, cierra con Escape y devuelve el foco al elemento que lo abrió al desmontarse. Estas conductas tienen pruebas automatizadas; la verificación manual con teclado y lector de pantalla debe registrarse por separado.

## 8. Uso y límites de esta guía

Al crear o ajustar una pantalla, consulta primero los tokens y componentes existentes en `frontend/src/index.css` y `frontend/src/components/ui.tsx`. Los valores descritos aquí son ejemplos de la implementación actual; no constituyen una escala nueva de diseño ni obligan a componentes que ya tienen variantes propias.

No se encontraron reglas implementadas para un eslogan formal, área de protección o tamaño mínimo del logotipo, ni una escala única de espaciado o radios. La guía no completa esos vacíos con decisiones inventadas; cualquier regla nueva de marca o diseño debe acordarse antes de incorporarla.

Los ratios de contraste se transcriben del informe existente y no fueron re-medidos para esta guía. Del mismo modo, los breakpoints y contenedores con scroll documentan comportamiento CSS, pero no sustituyen la comprobación visual a 390 px. Las pruebas automatizadas de foco y campos tampoco sustituyen navegación manual o prueba con NVDA.
