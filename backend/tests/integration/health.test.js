const express = require('express');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { errorHandler } = require('../../src/middlewares/errors');

function crearApp(
  query = jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
  logger = { info: jest.fn(), error: jest.fn() }
) {
  return createApp({
    db: { query },
    config: { nodeEnv: 'test' },
    logger,
  });
}

describe('GET /api/salud', () => {
  test('responde 200 cuando la base de datos está disponible', async () => {
    const query = jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] });
    const app = crearApp(query);
    const res = await request(app).get('/api/salud');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ estado: 'disponible', base_de_datos: 'conectada' });
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  test('responde 503 cuando la base de datos no responde', async () => {
    const query = jest.fn().mockRejectedValue(new Error('base no disponible'));
    const app = crearApp(query);
    const res = await request(app).get('/api/salud');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ estado: 'degradado', base_de_datos: 'no_disponible' });
  });
});

describe('API', () => {
  test('un JSON mal formado responde 400 sin registrar ni devolver el cuerpo', async () => {
    const logger = { info: jest.fn(), error: jest.fn() };
    const app = crearApp(undefined, logger);
    const cuerpo = '{"dato":"contenido-secreto-prueba"';

    const res = await request(app)
      .post('/api/no-existe')
      .set('Content-Type', 'application/json')
      .send(cuerpo);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        codigo: 'JSON_INVALIDO',
        mensaje: 'El cuerpo de la petición no es un JSON válido.',
      },
    });
    expect(res.text).not.toContain('contenido-secreto-prueba');
    expect(JSON.stringify([...logger.info.mock.calls, ...logger.error.mock.calls]))
      .not.toContain('contenido-secreto-prueba');
  });

  test('un cuerpo mayor de 100 KB responde 413 sin registrar ni devolver el cuerpo', async () => {
    const logger = { info: jest.fn(), error: jest.fn() };
    const app = crearApp(undefined, logger);
    const marcador = 'secreto-cuerpo-grande';
    const prefijo = '{"dato":"';
    const sufijo = '"}';
    const cuerpo = `${prefijo}${marcador}${'x'.repeat(100 * 1024)}${sufijo}`;

    const res = await request(app)
      .post('/api/no-existe')
      .set('Content-Type', 'application/json')
      .send(cuerpo);

    expect(res.status).toBe(413);
    expect(res.body).toEqual({
      error: {
        codigo: 'CUERPO_DEMASIADO_GRANDE',
        mensaje: 'El cuerpo de la petición es demasiado grande.',
      },
    });
    expect(res.text).not.toContain(marcador);
    expect(JSON.stringify([...logger.info.mock.calls, ...logger.error.mock.calls]))
      .not.toContain(marcador);
  });

  test('un JSON justo debajo del límite de 100 KB se procesa', async () => {
    const app = crearApp();
    const bytesObjetivo = 100 * 1024 - 1;
    const bytesEstructura = Buffer.byteLength(JSON.stringify({ dato: '' }));
    const cuerpo = JSON.stringify({
      dato: 'x'.repeat(bytesObjetivo - bytesEstructura),
    });

    expect(Buffer.byteLength(cuerpo)).toBe(bytesObjetivo);

    const res = await request(app)
      .post('/api/no-existe')
      .set('Content-Type', 'application/json')
      .send(cuerpo);

    expect(res.status).toBe(404);
    expect(res.body.error.codigo).toBe('RUTA_NO_ENCONTRADA');
  });

  test('una ruta inexistente responde 404 con mensaje claro', async () => {
    const app = crearApp();
    const res = await request(app).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        codigo: 'RUTA_NO_ENCONTRADA',
        mensaje: 'La ruta solicitada no existe.',
      },
    });
  });

  test('un error 500 no expone mensaje interno ni traza', async () => {
    const logger = { error: jest.fn() };
    const app = express();
    app.get('/error-prueba', () => {
      throw new Error('dato-interno-prueba');
    });
    app.use(errorHandler({ logger }));

    const res = await request(app).get('/error-prueba');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        codigo: 'ERROR_INTERNO',
        mensaje: 'Ocurrió un error inesperado. Intenta de nuevo.',
      },
    });
    expect(res.text).not.toContain('dato-interno-prueba');
    expect(logger.error).toHaveBeenCalled();
  });
});
