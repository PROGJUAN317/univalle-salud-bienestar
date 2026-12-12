# 0018. Administración de usuarios: búsqueda, rol y estado

## Contexto

El administrador necesita encontrar a una persona por su documento para agendar en su nombre, y
cambiar el rol o el estado de una cuenta. Si el sistema se queda sin administradores activos, nadie
puede recuperarlo desde la aplicación: el script del primer administrador se niega a correr cuando
ya existe uno, aunque esté inactivo.

## Decisión 1: bloquear filas para proteger al último administrador

Con dos administradores, A y B, si cada uno le quita el acceso al otro a la vez, ambas peticiones
cuentan dos administradores y las dos pasan. Por eso, dentro de una transacción, el servicio bloquea
con `SELECT ... FOR UPDATE` a la persona y a todos los administradores activos, cuenta, aplica la
regla pura `conservarAdministradorActivo` y actualiza. La segunda petición espera el `COMMIT` de la
primera y cuenta de nuevo. Las filas se bloquean ordenadas por `id` para que dos transacciones no se
esperen mutuamente.

**Beneficio.** Funciona con varias instancias del servidor y sin migración. La regla se prueba sin base.

**Costo.** Los cambios de rol y estado se atienden de uno en uno. No protege contra SQL directo.

**Alternativas.** Un trigger en la base cubriría también el SQL directo, pero requiere una migración
y deja la regla fuera del servicio. El aislamiento `SERIALIZABLE` evita escribir el bloqueo, pero
obliga a reintentar las transacciones que PostgreSQL rechace.

## Decisión 2: búsqueda exacta con datos mínimos

Se busca el número completo y se devuelven solo `id`, nombre y documento, con un máximo de 10
resultados. Se incluyen todos los roles y estados: los tres roles pueden ser titulares de una cita, y
una cuenta inactiva debe poder encontrarse para reactivarla. Agendar para una cuenta inactiva ya
responde 404.

**Beneficio.** No permite recorrer la lista de personas escribiendo pocos dígitos.

**Costo.** Hay que escribir el documento completo, y el resultado no indica el rol ni el estado.

**Alternativa.** La búsqueda por prefijo es más cómoda, pero expone datos de personas que no se buscaban.

## Decisión 3: el perfil profesional sigue a la cuenta

`profesionales.activo` se actualiza en la misma transacción: es verdadero solo si la cuenta está activa
y tiene el rol `profesional`. Para pasar a `profesional` debe existir el perfil con especialidad.

**Beneficio.** Quien deja de ser profesional no sigue recibiendo citas, y conserva su historial.

**Costo.** Una persona registrada como paciente no puede pasar a profesional por esta ruta, porque
no tiene especialidad. Además, sus citas futuras no se cancelan solas.

**Alternativa.** Aceptar la especialidad en el cambio de rol resolvería el primer costo, pero mezcla
dos operaciones en una ruta. Queda para cuando se necesite.
