# 0014: Fuentes tipográficas locales


## Contexto

El frontend necesita mantener una identidad tipográfica coherente con la documentación del proyecto y evitar la dependencia de servicios externos para cargar las fuentes.

La configuración tipográfica debe ser compatible con una política de seguridad de contenido (CSP) estricta, que permita cargar recursos únicamente desde el mismo origen mediante `'self'`.

Actualmente se requiere definir una solución para las fuentes utilizadas en los títulos y en los textos generales de la interfaz.

## Alternativas consideradas

### 1. Mantener DM Sans y Quicksand desde Google Fonts

**Beneficios:**

- Evita modificar la identidad visual que se utiliza actualmente en la interfaz.
- Conserva la configuración de carga de fuentes externas existente.
- No requiere incorporar archivos de fuentes adicionales al paquete del frontend.

**Costos y desventajas:**

- No coincide con la identidad tipográfica documentada para el proyecto.
- Depende de dominios externos para cargar las fuentes.
- Es incompatible con la política de seguridad de contenido estricta prevista, que busca permitir recursos únicamente desde el mismo origen.

### 2. Utilizar fuentes del sistema

**Beneficios:**

- No requiere instalar dependencias adicionales ni incluir archivos de fuentes en el proyecto.
- Evita solicitudes a servicios externos.
- Reduce los recursos que debe distribuir el frontend.

**Costos y desventajas:**

- La apariencia tipográfica puede variar según el sistema operativo y los dispositivos de las personas usuarias.
- No garantiza conservar con fidelidad la identidad tipográfica definida para el proyecto.

### 3. Utilizar Poppins y Lato mediante Fontsource local

**Beneficios:**

- Coincide con la identidad tipográfica documentada para el proyecto.
- Permite utilizar Poppins para los títulos y Lato para los textos generales.
- Las fuentes se sirven desde el mismo origen mediante dependencias locales de Fontsource.
- Evita solicitudes a Google Fonts y otros dominios externos.
- Es compatible con una política de seguridad de contenido que permita recursos del mismo origen mediante `'self'`.

**Costos y desventajas:**

- Es necesario incorporar las dependencias de Fontsource al frontend.
- Los archivos de las fuentes aumentan los recursos incluidos en el paquete de la aplicación.

## Decisión

Se decide utilizar **Poppins para los títulos y Lato para los textos generales de la interfaz**, incorporando ambas fuentes mediante dependencias locales de Fontsource.

Esta alternativa permite mantener la identidad tipográfica documentada y servir los recursos desde el mismo origen, sin depender de servicios externos.

## Consecuencias

### Positivas

- Se mantiene una identidad tipográfica coherente en la interfaz.
- Se eliminan las solicitudes externas necesarias para cargar las fuentes.
- Se facilita el cumplimiento de la política de seguridad de contenido (CSP) con `'self'`.
- La carga de las fuentes deja de depender de la disponibilidad de Google Fonts.

### Costos asumidos

- El proyecto debe mantener las dependencias locales de Fontsource.
- Los archivos tipográficos ocupan espacio dentro de los recursos distribuidos con el frontend.
