const { ejecutarEnTransaccion } = require('../../src/repositories/transacciones');

function crearDb() {
  const cliente = {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn(),
  };
  const db = { connect: jest.fn().mockResolvedValue(cliente) };

  return { cliente, db };
}

describe('ejecutarEnTransaccion', () => {
  test('confirma la operación y libera el cliente', async () => {
    const { cliente, db } = crearDb();
    const operacion = jest.fn().mockResolvedValue('resultado');

    await expect(ejecutarEnTransaccion(db, operacion)).resolves.toBe('resultado');

    expect(db.connect).toHaveBeenCalledTimes(1);
    expect(cliente.query.mock.calls.map(([consulta]) => consulta)).toEqual([
      'BEGIN',
      'COMMIT',
    ]);
    expect(operacion).toHaveBeenCalledWith(cliente);
    expect(cliente.release).toHaveBeenCalledTimes(1);
  });

  test('revierte y libera el cliente si la operación falla', async () => {
    const { cliente, db } = crearDb();
    const errorOperacion = new Error('fallo esperado');
    const operacion = jest.fn().mockRejectedValue(errorOperacion);

    await expect(ejecutarEnTransaccion(db, operacion)).rejects.toBe(errorOperacion);

    expect(cliente.query.mock.calls.map(([consulta]) => consulta)).toEqual([
      'BEGIN',
      'ROLLBACK',
    ]);
    expect(cliente.release).toHaveBeenCalledTimes(1);
  });

  test('no pierde el error original si también falla el rollback', async () => {
    const { cliente, db } = crearDb();
    const errorOperacion = new Error('fallo esperado');
    const errorRollback = new Error('fallo al revertir');
    cliente.query
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(errorRollback);
    const operacion = jest.fn().mockRejectedValue(errorOperacion);

    await expect(ejecutarEnTransaccion(db, operacion)).rejects.toMatchObject({
      name: 'AggregateError',
      errors: [errorOperacion, errorRollback],
    });

    expect(cliente.release).toHaveBeenCalledWith(errorRollback);
    expect(cliente.release).toHaveBeenCalledTimes(1);
  });
});
