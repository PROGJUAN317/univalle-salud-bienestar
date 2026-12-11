const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { AppError } = require('../../src/middlewares/errors');
const { crearServicioEventos } = require('../../src/services/eventos');

const participantes = [
  { id: '3', usuario_id: '10', nombre_completo: 'Ana Prueba', estado: 'activa', origen: 'autogestion' },
  { id: '4', usuario_id: '11', nombre_completo: 'Luis Prueba', estado: 'cancelada', origen: 'administrativa' },
];

describe('servicio listarParticipantes', () => {
  function crearServicio(evento) {
    const db = { query: jest.fn() };
    const eventos = { buscarPorId: jest.fn().mockResolvedValue(evento) };
    const inscripciones = { listarParticipantes: jest.fn().mockResolvedValue(participantes) };
    const servicio = crearServicioEventos({ db, eventos, inscripciones });
    return { servicio, db, inscripciones };
  }

  test('válido: devuelve los participantes del evento, activos y cancelados', async () => {
    const { servicio, db, inscripciones } = crearServicio({ id: '7', estado: 'activo' });

    await expect(servicio.listarParticipantes('7')).resolves.toEqual(participantes);
    expect(inscripciones.listarParticipantes).toHaveBeenCalledWith(db, '7');
  });

  test('límite: un evento cancelado sigue mostrando a sus participantes (decisión 2)', async () => {
    const { servicio } = crearServicio({ id: '7', estado: 'cancelado' });

    await expect(servicio.listarParticipantes('7')).resolves.toEqual(participantes);
  });

  test('rechazo: un evento que no existe responde 404 sin consultar inscripciones', async () => {
    const { servicio, inscripciones } = crearServicio(null);

    await expect(servicio.listarParticipantes('99')).rejects.toMatchObject({
      status: 404,
      codigo: 'EVENTO_NO_ENCONTRADO',
    });
    expect(inscripciones.listarParticipantes).not.toHaveBeenCalled();
  });
});

describe('GET /api/eventos/:id/inscripciones', () => {
  const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-de-prueba' };

  function crearApp(servicioEventos, rol = 'administrador') {
    const usuariosRepository = {
      buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({
        id: '42',
        rol,
        activo: true,
        debe_cambiar_contrasena: false,
      }),
    };
    const app = createApp({
      db: { query: jest.fn() },
      config,
      logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
      usuariosRepository,
      servicioEventos,
    });
    const token = jwt.sign({ sub: '42' }, config.jwtSecret, { algorithm: 'HS256' });
    return { app, token };
  }

  function consultar(app, token, id) {
    return request(app).get(`/api/eventos/${id}/inscripciones`).set('Authorization', `Bearer ${token}`);
  }

  test('el administrador consulta: 200 sin caché con los participantes', async () => {
    const servicioEventos = { listarParticipantes: jest.fn().mockResolvedValue(participantes) };
    const { app, token } = crearApp(servicioEventos);

    const respuesta = await consultar(app, token, '7');

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.body).toEqual({ participantes });
    expect(servicioEventos.listarParticipantes).toHaveBeenCalledWith('7');
  });

  test.each(['paciente', 'profesional'])('un %s no ve los participantes: 403', async (rol) => {
    const servicioEventos = { listarParticipantes: jest.fn() };
    const { app, token } = crearApp(servicioEventos, rol);

    const respuesta = await consultar(app, token, '7');

    expect(respuesta.status).toBe(403);
    expect(servicioEventos.listarParticipantes).not.toHaveBeenCalled();
  });

  test('un identificador inválido responde 400 sin llamar al servicio', async () => {
    const servicioEventos = { listarParticipantes: jest.fn() };
    const { app, token } = crearApp(servicioEventos);

    const respuesta = await consultar(app, token, 'abc');

    expect(respuesta.status).toBe(400);
    expect(servicioEventos.listarParticipantes).not.toHaveBeenCalled();
  });

  test('un evento que no existe responde 404', async () => {
    const servicioEventos = {
      listarParticipantes: jest.fn().mockRejectedValue(new AppError('El evento no existe.', 404, 'EVENTO_NO_ENCONTRADO')),
    };
    const { app, token } = crearApp(servicioEventos);

    const respuesta = await consultar(app, token, '99');

    expect(respuesta.status).toBe(404);
    expect(respuesta.body.error.codigo).toBe('EVENTO_NO_ENCONTRADO');
  });
});
