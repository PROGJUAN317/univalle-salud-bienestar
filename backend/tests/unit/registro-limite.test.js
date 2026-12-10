const express = require('express');
const request = require('supertest');
const authRouter = require('../../src/routes/auth');
const { errorHandler } = require('../../src/middlewares/errors');

const datosRegistro = {
  tipo_documento: 'CC',
  numero_documento: '12345678',
  nombre_completo: 'Ana Prueba',
  correo: 'ana.prueba@correounivalle.edu.co',
  fecha_nacimiento: '1995-06-15',
  vinculo: 'estudiante',
  contrasena: 'claveSegura1',
};

function crearApp({ cuentaExistente = false } = {}) {
  const usuariosRepository = {
    existePorDocumentoOCorreo: jest.fn().mockResolvedValue(cuentaExistente),
    crear: jest.fn().mockResolvedValue({ id: '1' }),
  };
  const logger = { error: jest.fn() };
  const app = express();
  app.use(express.json());
  app.use(
    '/api/auth',
    authRouter({
      usuariosRepository,
      config: { nodeEnv: 'test' },
      rateLimits: { ventanaMs: 15 * 60 * 1000, porIdentidad: 5, porIp: 30 },
    })
  );
  app.use(errorHandler({ logger }));

  return { app, usuariosRepository };
}

describe('límite de intentos de registro', () => {
  test('cuenta respuestas 400 y 409; el undécimo intento fallido responde 429 con Retry-After', async () => {
    const { app, usuariosRepository } = crearApp({ cuentaExistente: true });
    const respuestas = [];

    for (let intento = 0; intento < 10; intento += 1) {
      respuestas.push(
        intento % 2 === 0
          ? await request(app).post('/api/auth/registro').send({})
          : await request(app).post('/api/auth/registro').send(datosRegistro)
      );
    }

    expect(respuestas.filter((respuesta) => respuesta.status === 400)).toHaveLength(5);
    expect(respuestas.filter((respuesta) => respuesta.status === 409)).toHaveLength(5);

    const bloqueada = await request(app).post('/api/auth/registro').send(datosRegistro);

    expect(bloqueada.status).toBe(429);
    expect(Number(bloqueada.headers['retry-after'])).toBeGreaterThan(0);
    expect(bloqueada.body.error.codigo).toBe('LIMITE_DE_REGISTROS');
    expect(usuariosRepository.existePorDocumentoOCorreo).toHaveBeenCalledTimes(5);
  });

  test('varios registros exitosos seguidos no consumen el límite por IP', async () => {
    const { app, usuariosRepository } = crearApp();
    const respuestas = [];

    for (let intento = 0; intento < 6; intento += 1) {
      respuestas.push(await request(app).post('/api/auth/registro').send(datosRegistro));
    }

    expect(respuestas.map((respuesta) => respuesta.status)).toEqual([
      201, 201, 201, 201, 201, 201,
    ]);
    expect(usuariosRepository.crear).toHaveBeenCalledTimes(6);
  });
});
