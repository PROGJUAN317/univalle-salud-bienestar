# 0011. Creación manual del primer administrador

## Contexto

El registro público siempre crea pacientes y no debe permitir que una persona se asigne el rol de
administrador. Se necesita crear la cuenta administrativa inicial sin añadir una ruta HTTP ni
permitir que el proceso cree administradores adicionales.

## Decisión

Usar `backend/scripts/crear-primer-admin.js`, ejecutado manualmente una sola vez. El script lee los
datos desde variables de entorno, reutiliza las reglas de validación del registro, guarda un hash
bcrypt y crea una cuenta activa con vínculo `trabajador` y
`debe_cambiar_contrasena = true`.

La creación ocurre en una transacción. Un bloqueo asesor transaccional serializa ejecuciones
simultáneas; después de adquirirlo, la segunda ejecución comprueba que ya existe un administrador y
se niega. Los documentos o correos existentes tampoco se promueven: el script rechaza la operación.
Las instrucciones de uso y limpieza de las variables están en
[autenticación](../autenticacion.md).

### Beneficios

- Reutiliza las reglas de validación y el hash de contraseña del registro.
- Evita una ruta pública o administrativa adicional para el alta inicial.
- La transacción, el bloqueo y la comprobación de administrador evitan duplicados por ejecuciones
  repetidas o simultáneas.
- La contraseña inicial debe cambiarse antes de acceder a rutas de negocio.

### Costos y limitaciones

- La persona operadora debe configurar temporalmente los datos en `.env` y borrarlos después.
- El script debe ejecutarse desde un entorno con acceso a la rama correcta de Neon.
- Quien tenga `DATABASE_URL` puede modificar la base directamente; el script no es una frontera de
  seguridad frente a credenciales filtradas.

## Alternativa no elegida: insertar el administrador a mano en SQL

**Beneficio.** No requiere añadir un script al repositorio y permite crear la cuenta con una
conexión SQL directa.

**Costo.** Obliga a repetir manualmente las reglas del registro y a generar correctamente el hash,
el vínculo y la bandera de cambio obligatorio. Es más fácil equivocarse, guardar una contraseña en
texto o modificar por error el rol de una cuenta existente.
