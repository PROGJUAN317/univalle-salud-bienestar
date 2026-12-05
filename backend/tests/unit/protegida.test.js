const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { crearProtegida } = require('../../src/middlewares/protegida');

const SECRETO = 'secreto-de-prueba-para-middleware-protegida';

function crearApp({ usuario, accion = 'citas:consultar' }) {
  const usuariosRepository = {
    buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue(usuario),
  };
  const protegida = crearProtegida({
    usuariosRepository,
    config: { jwtSecret: SECRETO },
    logger: { error: jest.fn() },
  });
  const app = express();
  app.get('/protegida', ...protegida(accion), (_req, res) => {
    res.status(200).json({ resultado: 'permitido' });
  });

  return { app, usuariosRepository };
}

function token() {
  return jwt.sign({ sub: '42' }, SECRETO, { algorithm: 'HS256' });
}

describe('middleware exigirContrasenaActualizada y helper protegida', () => {
  test('autentica antes de consultar la ruta protegida', async () => {
    const { app, usuariosRepository } = crearApp({ usuario: null });
    const respuesta = await request(app).get('/protegida');

    expect(respuesta.status).toBe(401);
    expect(respuesta.body.error.codigo).toBe('SESION_NO_VALIDA');
    expect(usuariosRepository.buscarUsuarioAutenticadoPorId).not.toHaveBeenCalled();
  });

  test('exige cambio antes de evaluar el permiso del rol', async () => {
    const { app } = crearApp({
      usuario: {
        id: '42',
        rol: 'paciente',
        activo: true,
        debe_cambiar_contrasena: true,
      },
      accion: 'usuarios:gestionar',
    });
    const respuesta = await request(app)
      .get('/protegida')
      .set('Authorization', `Bearer ${token()}`);

    expect(respuesta.status).toBe(403);
    expect(respuesta.body).toEqual({
      error: {
        codigo: 'CAMBIO_CONTRASENA_REQUERIDO',
        mensaje: 'Debes cambiar tu contraseña antes de continuar.',
      },
    });
  });

  test('evalúa el permiso después del cambio obligatorio', async () => {
    const { app } = crearApp({
      usuario: {
        id: '42',
        rol: 'paciente',
        activo: true,
        debe_cambiar_contrasena: false,
      },
      accion: 'usuarios:gestionar',
    });
    const respuesta = await request(app)
      .get('/protegida')
      .set('Authorization', `Bearer ${token()}`);

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
  });

  test('continúa a una acción permitida cuando no hay cambio pendiente', async () => {
    const { app } = crearApp({
      usuario: {
        id: '42',
        rol: 'paciente',
        activo: true,
        debe_cambiar_contrasena: false,
      },
    });
    const respuesta = await request(app)
      .get('/protegida')
      .set('Authorization', `Bearer ${token()}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ resultado: 'permitido' });
  });
});
