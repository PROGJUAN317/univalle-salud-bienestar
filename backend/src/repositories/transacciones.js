async function ejecutarEnTransaccion(db, operacion) {
  const cliente = await db.connect();
  let transaccionIniciada = false;
  let clienteLiberado = false;

  try {
    await cliente.query('BEGIN');
    transaccionIniciada = true;

    const resultado = await operacion(cliente);
    await cliente.query('COMMIT');
    transaccionIniciada = false;
    return resultado;
  } catch (error) {
    if (transaccionIniciada) {
      try {
        await cliente.query('ROLLBACK');
      } catch (errorRollback) {
        cliente.release(errorRollback);
        clienteLiberado = true;
        throw new AggregateError(
          [error, errorRollback],
          'Falló la operación y no se pudo revertir la transacción.',
          { cause: errorRollback }
        );
      }
    }

    throw error;
  } finally {
    if (!clienteLiberado) cliente.release();
  }
}

module.exports = { ejecutarEnTransaccion };
