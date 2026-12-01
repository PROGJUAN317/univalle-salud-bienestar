const express = require('express');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { errorHandler } = require('../../src/middlewares/errors');

function crearApp(query = jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] })) {
  return createApp({
    db: { query },
    config: { nodeEnv: 'test' },
    logger: { info: jest.fn(), error: jest.fn() },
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
