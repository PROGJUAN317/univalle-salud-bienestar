# 0008. Tres roles y permisos en dos capas

## Decisión: mantener tres roles y separar permiso de titularidad

El sistema usa únicamente los roles `paciente`, `profesional` y `administrador`. La función pura
`puede(rol, accion)` resuelve el permiso general mediante una matriz cerrada de acciones y roles.
Una segunda función, `puedeSobre(usuario, accion, recurso)`, deberá resolver si la persona puede
actuar sobre los datos concretos según su titularidad. La implementación de esta segunda capa queda
fuera del PR 5a.

El administrador aparece explícitamente en las acciones comunes, pero no obtiene por ese hecho
titularidad sobre las citas o inscripciones de otras personas. La representación administrativa y
la titularidad se comprobarán en la capa `puedeSobre`.

**Beneficio.** Los roles describen capacidades generales sin multiplicarse por módulo o por
propiedad de datos. La misma acción puede usarse con distintos recursos y la titularidad se valida
en un lugar separado.

**Costo.** Autorizar una operación completa requiere aplicar las dos capas y probar tanto el permiso
general como la titularidad. Usar solo `puede` en una operación sobre datos personales sería
insuficiente.

## Alternativa: duplicar acciones por alcance

Una alternativa sería definir acciones distintas como `citas:ver-propias` y `citas:ver-todas`,
asignando las segundas al administrador.

**Beneficio.** La diferencia de alcance queda visible en el nombre de cada acción y puede parecer
más directa al proteger una ruta.

**Costo.** Cada módulo necesitaría variantes para propiedad y representación; la matriz crecería y
duplicaría decisiones que dependen del recurso concreto. También se corre el riesgo de conceder
acceso general a datos de terceros solo porque la persona tiene el rol administrador.

## Alternativa: crear roles adicionales por operación o módulo

Otra opción sería añadir roles como `gestor_eventos` o `administrador_citas`.

**Beneficio.** Los permisos de módulos particulares se podrían expresar directamente en el rol.

**Costo.** Multiplica los roles y acopla la identidad de la persona con cada función del sistema.
La matriz de `puede` y la administración de usuarios se vuelven más complejas a medida que se
agregan módulos.

## Acciones aprobadas

La matriz completa de acciones y roles está en [roles-y-permisos.md](../roles-y-permisos.md).
