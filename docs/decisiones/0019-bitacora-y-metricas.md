# 0019. Bitácora mínima y métricas

## Contexto

Un administrador puede cambiar el rol o el estado de otra persona. Sin un registro, no hay forma de
saber quién lo hizo ni cuándo. Además, el panel mostraba cifras inventadas.

## Decisión 1: escribir en la misma transacción

`registrar(cliente, evento)` recibe el cliente de la transacción de la operación. Se guardan la
operación y su registro, o ninguno de los dos.

**Beneficio.** No hay cambios sin registro ni registros de cambios que no ocurrieron.

**Costo.** Si la bitácora falla, la operación también falla. Por eso la migración 006 debe aplicarse
**antes** de desplegar esta versión: sin la tabla, el registro público responde 500.

**Alternativa.** Escribir después, o en segundo plano, no detiene la operación, pero puede perder registros.

## Decisión 2: lista cerrada de campos

Solo se aceptan `actor_id`, `titular_id`, `accion`, `entidad_id` y `origen`. Cualquier otro campo
produce un error que nombra el campo, nunca su valor.

**Beneficio.** Nadie puede guardar por descuido un correo, un documento o el motivo de una cita. Una
lista de campos prohibidos fallaría con el primer campo nuevo que nadie recordara agregar.

**Costo.** La bitácora dice que cambió el rol, pero no de cuál a cuál.

## Decisión 3: un trigger impide modificar o borrar

La base rechaza `UPDATE`, `DELETE` y `TRUNCATE` sobre `auditoria`.

**Beneficio.** Protege también frente a errores en el código o a SQL escrito a mano.

**Costo.** No hay limpieza automática. El dueño de la base puede quitar el trigger: no protege si se
filtra `DATABASE_URL`.

**Alternativa.** No ofrecer una función para borrar es más simple, pero solo protege desde la aplicación.

## Decisión 4: identificadores sin llave foránea

**Beneficio.** Registrar no bloquea filas de `usuarios`, que los cambios de rol ya bloquean
([ADR 0018](./0018-administracion-de-usuarios.md)), y el historial no depende de que la cuenta exista.

**Costo.** La base no comprueba que el identificador exista. En la aplicación siempre sale de la
sesión o de la fila recién guardada.

## Decisión 5: métricas en una sola consulta

Se calculan al pedirlas, en una sentencia, para que todas las cifras sean del mismo instante.

**Beneficio.** No hay tablas de resumen que mantener al día.

**Costo.** Cada consulta recorre las tablas. A esta escala es aceptable.

## Cómo registrar otra operación

Citas, eventos e inscripciones todavía no escriben en la bitácora. Para agregarlas:

1. Incluir la acción en `ACCIONES` de `backend/src/repositories/auditoria.js`, como `cita.cancelar`.
2. Agregar su texto en `frontend/src/pages/admin/Bitacora.tsx`.
3. Llamar a `registrar` dentro de `ejecutarEnTransaccion`, con el mismo cliente:

```js
await auditoria.registrar(cliente, {
  actor_id: ejecutorId,       // quien tiene la sesión
  titular_id: cita.paciente_id,
  accion: 'cita.cancelar',
  entidad_id: cita.id,
  origen: 'administrativa',   // o 'autogestion'
});
```
