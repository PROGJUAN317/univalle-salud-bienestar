const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { autenticar } = require('../../src/middlewares/autenticar');

const SECRETO = 'secreto-de-prueba-para-middleware-autenticar';

describe('middleware autenticar', () => {
  test('consulta el estado actual y adjunta solo los cuatro campos de autorización', async () => {
    const usuarioActual = {
      id: '42',
      rol: 'profesional',
      activo: true,
      debe_cambiar_contrasena: true,
      nombre_completo: 'Ana Prueba',
      correo: 'privado@correounivalle.edu.co',
      tipo_documento: 'CC',
      numero_documento: '12345678',
      vinculo: 'estudiante',
      contrasena_hash: 'hash-interno',
    };
    const usuariosRepository = {
      buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue(usuarioActual),
    };
    const app = express();
    app.get(
      '/protegido',
      autenticar({ usuariosRepository, config: { jwtSecret: SECRETO } }),
      (req, res) => res.json(req.usuario)
    );
    const token = jwt.sign({ sub: '42' }, SECRETO, {
      algorithm: 'HS256',
      expiresIn: '8h',
    });

    const respuesta = await request(app)
      .get('/protegido')
      .set('Authorization', `Bearer ${token}`);

    expect(respuesta.status).toBe(200);
    expect(Object.keys(respuesta.body)).toEqual([
      'id',
      'rol',
      'activo',
      'debe_cambiar_contrasena',
    ]);
    expect(respuesta.body).toEqual({
      id: '42',
      rol: 'profesional',
      activo: true,
      debe_cambiar_contrasena: true,
    });
    expect(usuariosRepository.buscarUsuarioAutenticadoPorId).toHaveBeenCalledTimes(1);
    expect(usuariosRepository.buscarUsuarioAutenticadoPorId).toHaveBeenCalledWith('42');
  });

  test('rechaza un usuario desactivado aunque el token sea válido', async () => {
    const usuariosRepository = {
      buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({
        id: '42',
        rol: 'paciente',
        activo: false,
        debe_cambiar_contrasena: false,
      }),
    };
    const app = express();
    app.get(
      '/protegido',
      autenticar({ usuariosRepository, config: { jwtSecret: SECRETO } }),
      (_req, res) => res.sendStatus(200)
    );
    const token = jwt.sign({ sub: '42' }, SECRETO, { algorithm: 'HS256' });

    const respuesta = await request(app)
      .get('/protegido')
      .set('Authorization', `Bearer ${token}`);

    expect(respuesta.status).toBe(401);
    expect(usuariosRepository.buscarUsuarioAutenticadoPorId).toHaveBeenCalledTimes(1);
    expect(respuesta.body).toEqual({
      error: {
        codigo: 'SESION_NO_VALIDA',
        mensaje: 'Sesión no válida. Inicia sesión de nuevo.',
      },
    });
  });

  test('GET /api/auth/yo reutiliza la única consulta para devolver el perfil público', async () => {
    const filaUsuario = {
      id: '42',
      nombre_completo: 'Ana Prueba',
      correo: 'ana@correounivalle.edu.co',
      tipo_documento: 'CC',
      numero_documento: '12345678',
      rol: 'paciente',
      vinculo: 'estudiante',
      debe_cambiar_contrasena: false,
      activo: true,
      fecha_nacimiento: '1995-06-15',
      contrasena_hash: 'hash-interno',
    };
    const usuariosRepository = {
      buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue(filaUsuario),
    };
    const app = createApp({
      db: { query: jest.fn() },
      usuariosRepository,
      config: { nodeEnv: 'test', jwtSecret: SECRETO, trustProxyHops: 0 },
      logger: { info: jest.fn(), error: jest.fn() },
    });
    const token = jwt.sign({ sub: '42' }, SECRETO, {
      algorithm: 'HS256',
      expiresIn: '8h',
    });

    const respuesta = await request(app)
      .get('/api/auth/yo')
      .set('Authorization', `Bearer ${token}`);

    expect(usuariosRepository.buscarUsuarioAutenticadoPorId).toHaveBeenCalledTimes(1);
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(Object.keys(respuesta.body.usuario)).toEqual([
      'id',
      'nombre_completo',
      'correo',
      'tipo_documento',
      'numero_documento',
      'rol',
      'vinculo',
      'debe_cambiar_contrasena',
    ]);
    expect(respuesta.text).not.toContain('activo');
    expect(respuesta.text).not.toContain('fecha_nacimiento');
    expect(respuesta.text).not.toContain('hash-interno');
  });
});
