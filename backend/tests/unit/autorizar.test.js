const express = require('express');
const request = require('supertest');
const { autorizar } = require('../../src/middlewares/autorizar');

function crearApp(accion, { rol, logger } = {}) {
  const app = express();
  app.get(
    '/protegida',
    (req, _res, next) => {
      if (rol !== undefined) req.usuario = { rol };
      next();
    },
    autorizar(accion, logger),
    (_req, res) => res.status(200).json({ resultado: 'permitido' })
  );
  return app;
}

describe('middleware autorizar', () => {
  test('responde 401 si no hay usuario autenticado', async () => {
    const respuesta = await request(crearApp('citas:consultar')).get('/protegida');

    expect(respuesta.status).toBe(401);
    expect(respuesta.body).toEqual({
      error: {
        codigo: 'SESION_NO_VALIDA',
        mensaje: 'Sesión no válida. Inicia sesión de nuevo.',
      },
    });
  });

  test('responde 403 con el formato y mensaje acordados si el rol no tiene permiso', async () => {
    const respuesta = await request(crearApp('usuarios:gestionar', { rol: 'paciente' }))
      .get('/protegida');

    expect(respuesta.status).toBe(403);
    expect(respuesta.body).toEqual({
      error: {
        codigo: 'SIN_PERMISO',
        mensaje: 'No tienes permiso para realizar esta acción.',
      },
    });
  });

  test('deniega y registra solo la acción cuando no está configurada', async () => {
    const logger = { error: jest.fn() };
    const respuesta = await request(
      crearApp('accion:no-configurada', { rol: 'administrador', logger })
    ).get('/protegida');

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
    expect(logger.error).toHaveBeenCalledWith(
      { accion: 'accion:no-configurada' },
      'Acción de autorización no definida en la matriz de permisos.'
    );
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('correo');
  });
});
