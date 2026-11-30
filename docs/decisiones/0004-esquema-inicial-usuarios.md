# 0004. Esquema inicial de usuarios

## Decisión elegida: ajustar la migración 001 antes de fusionarla

**Decisión.** Actualizar `db/migrations/001_usuarios.sql` para que el esquema inicial refleje las reglas aprobadas: vínculo obligatorio (`estudiante` o `trabajador`), fecha de nacimiento obligatoria y no futura según `America/Bogota`, y `debe_cambiar_contrasena` obligatorio con valor por defecto `false`. Se conservan las restricciones de unicidad y los demás defaults existentes.

**Beneficio.** `main` recibe un único esquema inicial coherente, sin publicar primero una versión incompleta de usuarios ni agregar una migración correctiva innecesaria.

**Costo.** Si la migración ya se aplicó en una rama personal de Neon, `schema_migrations` la marcará como aplicada y no volverá a ejecutarla automáticamente. Cada persona debe reconstruir su rama desde la rama padre o limpiar únicamente sus tablas y el registro de esa migración, siguiendo el procedimiento acordado para su rama.

## Alternativa: crear una migración 002

**Decisión alternativa.** Mantener intacta la migración 001 y aplicar los ajustes en una nueva migración.

**Beneficio.** Conserva literalmente la migración anterior en los entornos donde ya se aplicó.

**Costo.** La 001 todavía no está en `main`; crear una 002 ahora produciría una versión intermedia del esquema que nunca debería ser la base compartida y complicaría la reconstrucción desde cero.

## Alternativa para validar la fecha

**Decisión alternativa.** Comparar `fecha_nacimiento` con `CURRENT_DATE` según la zona de sesión de PostgreSQL, en lugar de `America/Bogota`.

**Beneficio.** La expresión de la restricción sería más simple.

**Costo.** La fecha podría no coincidir con el día civil de Tuluá alrededor del cambio de día si la sesión de PostgreSQL usa UTC.
