const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { AppError } = require('../../src/middlewares/errors');
const { crearServicioEventos } = require('../../src/services/eventos');

const FECHA = new Date('2026-12-20T15:00:00-05:00');

function filaEvento(cambios = {}) {
  return {
    id: '7',
    nombre: 'Taller de yoga',
    descripcion: 'Trae ropa cómoda.',
    fecha_hora: FECHA,
    cupos: 20,
    estado: 'activo',
    creado_por_id: '1',
    creado_en: new Date('2026-12-01T09:00:00-05:00'),
    ...cambios,
  };
}

const publico = {
  id: '7',
  nombre: 'Taller de yoga',
  descripcion: 'Trae ropa cómoda.',
  fecha_hora: FECHA,
  cupos: 20,
  estado: 'activo',
};

describe('servicio de consulta de eventos', () => {
  function crearServicio({ lista = [], evento = filaEvento(), activas = 0 } = {}) {
    const db = { query: jest.fn() };
    const eventos = {
      listar: jest.fn().mockResolvedValue(lista),
      buscarPorId: jest.fn().mockResolvedValue(evento),
    };
    const inscripciones = { contarActivasPorEvento: jest.fn().mockResolvedValue(activas) };
    return { servicio: crearServicioEventos({ db, eventos, inscripciones }), db, eventos, inscripciones };
  }

  describe('listarEventos', () => {
    test('devuelve cada evento con sus cupos ocupados y restantes, y su estado', async () => {
      const { servicio, db, eventos } = crearServicio({
        lista: [
          filaEvento({ cupos_ocupados: 5 }),
          filaEvento({ id: '8', estado: 'cancelado', cupos_ocupados: 0 }),
        ],
      });

      await expect(servicio.listarEventos()).resolves.toEqual([
        { ...publico, cupos_ocupados: 5, cupos_restantes: 15 },
        { ...publico, id: '8', estado: 'cancelado', cupos_ocupados: 0, cupos_restantes: 20 },
      ]);
      expect(eventos.listar).toHaveBeenCalledWith(db);
    });

    test('no expone quién creó el evento ni cuándo', async () => {
      const { servicio } = crearServicio({ lista: [filaEvento({ cupos_ocupados: 0 })] });
      const [evento] = await servicio.listarEventos();
      expect(evento).not.toHaveProperty('creado_por_id');
      expect(evento).not.toHaveProperty('creado_en');
    });

    test('sin eventos devuelve una lista vacía', async () => {
      const { servicio } = crearServicio({ lista: [] });
      await expect(servicio.listarEventos()).resolves.toEqual([]);
    });

    test('un evento lleno queda con 0 cupos restantes', async () => {
      const { servicio } = crearServicio({ lista: [filaEvento({ cupos: 1, cupos_ocupados: 1 })] });
      const [evento] = await servicio.listarEventos();
      expect(evento).toMatchObject({ cupos_ocupados: 1, cupos_restantes: 0 });
    });
  });

  describe('obtenerEvento', () => {
    test('devuelve el evento con los cupos contados por el repositorio de inscripciones', async () => {
      const { servicio, db, eventos, inscripciones } = crearServicio({ activas: 19 });

      await expect(servicio.obtenerEvento('7')).resolves.toEqual({
        ...publico,
        cupos_ocupados: 19,
        cupos_restantes: 1,
      });
      expect(eventos.buscarPorId).toHaveBeenCalledWith(db, '7');
      expect(inscripciones.contarActivasPorEvento).toHaveBeenCalledWith(db, '7');
    });

    test('si el evento no existe responde 404', async () => {
      const { servicio, inscripciones } = crearServicio({ evento: null });
      await expect(servicio.obtenerEvento('99')).rejects.toMatchObject({
        status: 404,
        codigo: 'EVENTO_NO_ENCONTRADO',
        message: 'El evento no existe.',
      });
      expect(inscripciones.contarActivasPorEvento).not.toHaveBeenCalled();
    });
  });
});

describe('rutas GET /api/eventos', () => {
  const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-de-prueba' };

  function crearApp(servicioEventos, usuario = { rol: 'paciente', debe_cambiar_contrasena: false }) {
    const usuariosRepository = {
      buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({ id: '42', activo: true, ...usuario }),
    };
    const app = createApp({
      db: { query: jest.fn() },
      config,
      logger: { info: jest.fn(), error: jest.fn() },
      usuariosRepository,
      servicioEventos,
    });
    const token = jwt.sign({ sub: '42' }, config.jwtSecret, { algorithm: 'HS256' });
    return { app, token };
  }

  const resultado = { ...publico, fecha_hora: FECHA.toISOString(), cupos_ocupados: 5, cupos_restantes: 15 };

  describe('GET /api/eventos', () => {
    test.each(['paciente', 'profesional', 'administrador'])('responde 200 con la lista a un %s', async (rol) => {
      const servicioEventos = { listarEventos: jest.fn().mockResolvedValue([resultado]) };
      const { app, token } = crearApp(servicioEventos, { rol, debe_cambiar_contrasena: false });

      const respuesta = await request(app).get('/api/eventos').set('Authorization', `Bearer ${token}`);

      expect(respuesta.status).toBe(200);
      expect(respuesta.headers['cache-control']).toBe('no-store');
      expect(respuesta.body).toEqual({ eventos: [resultado] });
    });

    test('sin sesión responde 401 y no consulta el servicio', async () => {
      const servicioEventos = { listarEventos: jest.fn() };
      const { app } = crearApp(servicioEventos);

      const respuesta = await request(app).get('/api/eventos');

      expect(respuesta.status).toBe(401);
      expect(respuesta.body.error.codigo).toBe('SESION_NO_VALIDA');
      expect(servicioEventos.listarEventos).not.toHaveBeenCalled();
    });

    test('si debe cambiar la contraseña responde 403 y no consulta el servicio', async () => {
      const servicioEventos = { listarEventos: jest.fn() };
      const { app, token } = crearApp(servicioEventos, { rol: 'paciente', debe_cambiar_contrasena: true });

      const respuesta = await request(app).get('/api/eventos').set('Authorization', `Bearer ${token}`);

      expect(respuesta.status).toBe(403);
      expect(respuesta.body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
      expect(servicioEventos.listarEventos).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/eventos/:id', () => {
    test('responde 200 con el evento', async () => {
      const servicioEventos = { obtenerEvento: jest.fn().mockResolvedValue(resultado) };
      const { app, token } = crearApp(servicioEventos);

      const respuesta = await request(app).get('/api/eventos/7').set('Authorization', `Bearer ${token}`);

      expect(respuesta.status).toBe(200);
      expect(respuesta.headers['cache-control']).toBe('no-store');
      expect(respuesta.body).toEqual({ evento: resultado });
      expect(servicioEventos.obtenerEvento).toHaveBeenCalledWith('7');
    });

    test.each(['abc', '0', '-3', '1.5', '007'])('con el identificador "%s" responde 400 sin llamar al servicio', async (id) => {
      const servicioEventos = { obtenerEvento: jest.fn() };
      const { app, token } = crearApp(servicioEventos);

      const respuesta = await request(app).get(`/api/eventos/${id}`).set('Authorization', `Bearer ${token}`);

      expect(respuesta.status).toBe(400);
      expect(respuesta.body.error).toMatchObject({
        codigo: 'DATOS_INVALIDOS',
        detalles: [{ campo: 'id', mensaje: 'El identificador del evento no es válido.' }],
      });
      expect(servicioEventos.obtenerEvento).not.toHaveBeenCalled();
    });

    test('si el servicio dice que no existe responde 404 con su mensaje', async () => {
      const servicioEventos = {
        obtenerEvento: jest.fn().mockRejectedValue(new AppError('El evento no existe.', 404, 'EVENTO_NO_ENCONTRADO')),
      };
      const { app, token } = crearApp(servicioEventos);

      const respuesta = await request(app).get('/api/eventos/99').set('Authorization', `Bearer ${token}`);

      expect(respuesta.status).toBe(404);
      expect(respuesta.body).toEqual({
        error: { codigo: 'EVENTO_NO_ENCONTRADO', mensaje: 'El evento no existe.' },
      });
    });
  });
});
