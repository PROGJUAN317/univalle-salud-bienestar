const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { AppError } = require('../../src/middlewares/errors');

const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-de-prueba' };

const cuerpo = {
  nombre: 'Taller de yoga',
  descripcion: 'Trae ropa cómoda.',
  fecha_hora: '2026-12-20T15:00',
  cupos: 20,
};

const creado = {
  id: '7',
  nombre: 'Taller de yoga',
  descripcion: 'Trae ropa cómoda.',
  fecha_hora: '2026-12-20T20:00:00.000Z',
  cupos: 20,
  estado: 'activo',
  creado_por_id: '42',
  creado_en: '2026-12-08T15:00:00.000Z',
};

function crearApp(servicioEventos, { rol = 'administrador', debe_cambiar_contrasena = false } = {}) {
  const usuariosRepository = {
    buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({
      id: '42',
      rol,
      activo: true,
      debe_cambiar_contrasena,
    }),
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

function publicar(app, token, datos) {
  return request(app).post('/api/eventos').set('Authorization', `Bearer ${token}`).send(datos);
}

describe('POST /api/eventos', () => {
  describe('válido', () => {
    test('el administrador crea el evento: 201 sin caché con el evento creado', async () => {
      const servicioEventos = { crearEvento: jest.fn().mockResolvedValue(creado) };
      const { app, token } = crearApp(servicioEventos);

      const respuesta = await publicar(app, token, cuerpo);

      expect(respuesta.status).toBe(201);
      expect(respuesta.headers['cache-control']).toBe('no-store');
      expect(respuesta.body).toEqual({ evento: creado });
      expect(servicioEventos.crearEvento).toHaveBeenCalledWith({ ...cuerpo, creadoPorId: '42' });
    });

    test('quién crea sale de la sesión: ignora creado_por_id, estado e id del cuerpo', async () => {
      const servicioEventos = { crearEvento: jest.fn().mockResolvedValue(creado) };
      const { app, token } = crearApp(servicioEventos);

      await publicar(app, token, { ...cuerpo, creado_por_id: '1', creadoPorId: '1', estado: 'cancelado', id: '5' });

      expect(servicioEventos.crearEvento).toHaveBeenCalledWith({ ...cuerpo, creadoPorId: '42' });
    });

    test('acepta los cupos escritos como texto numérico, como los envía un formulario', async () => {
      const servicioEventos = { crearEvento: jest.fn().mockResolvedValue(creado) };
      const { app, token } = crearApp(servicioEventos);

      await publicar(app, token, { ...cuerpo, cupos: ' 20 ' });

      expect(servicioEventos.crearEvento).toHaveBeenCalledWith(expect.objectContaining({ cupos: 20 }));
    });

    test('la descripción es opcional', async () => {
      const servicioEventos = { crearEvento: jest.fn().mockResolvedValue(creado) };
      const { app, token } = crearApp(servicioEventos);
      const sinDescripcion = { ...cuerpo };
      delete sinDescripcion.descripcion;

      const respuesta = await publicar(app, token, sinDescripcion);

      expect(respuesta.status).toBe(201);
      expect(servicioEventos.crearEvento).toHaveBeenCalledWith(expect.not.objectContaining({ descripcion: expect.anything() }));
    });
  });

  describe('rechazo', () => {
    test.each(['paciente', 'profesional'])('un %s recibe 403 y no se llama al servicio', async (rol) => {
      const servicioEventos = { crearEvento: jest.fn() };
      const { app, token } = crearApp(servicioEventos, { rol });

      const respuesta = await publicar(app, token, cuerpo);

      expect(respuesta.status).toBe(403);
      expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
      expect(servicioEventos.crearEvento).not.toHaveBeenCalled();
    });

    test('sin sesión responde 401', async () => {
      const servicioEventos = { crearEvento: jest.fn() };
      const { app } = crearApp(servicioEventos);

      const respuesta = await request(app).post('/api/eventos').send(cuerpo);

      expect(respuesta.status).toBe(401);
      expect(servicioEventos.crearEvento).not.toHaveBeenCalled();
    });

    test('un administrador que debe cambiar la contraseña recibe 403', async () => {
      const servicioEventos = { crearEvento: jest.fn() };
      const { app, token } = crearApp(servicioEventos, { debe_cambiar_contrasena: true });

      const respuesta = await publicar(app, token, cuerpo);

      expect(respuesta.status).toBe(403);
      expect(respuesta.body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
      expect(servicioEventos.crearEvento).not.toHaveBeenCalled();
    });

    test('con tipos equivocados responde 400 con cada campo y no llama al servicio', async () => {
      const servicioEventos = { crearEvento: jest.fn() };
      const { app, token } = crearApp(servicioEventos);

      const respuesta = await publicar(app, token, { nombre: 5, descripcion: 3, fecha_hora: 20261220, cupos: 'veinte' });

      expect(respuesta.status).toBe(400);
      expect(respuesta.body.error).toEqual({
        codigo: 'DATOS_INVALIDOS',
        mensaje: 'Hay datos por corregir.',
        detalles: [
          { campo: 'nombre', mensaje: 'Escribe el nombre del evento.' },
          { campo: 'descripcion', mensaje: 'La descripción debe ser texto.' },
          { campo: 'fecha_hora', mensaje: 'Indica la fecha y la hora del evento, por ejemplo 2026-12-20T15:00.' },
          { campo: 'cupos', mensaje: 'Los cupos deben ser un número entero mayor que 0.' },
        ],
      });
      expect(servicioEventos.crearEvento).not.toHaveBeenCalled();
    });

    test('las reglas del servicio (cupos en 0, fecha pasada) llegan con su mensaje', async () => {
      const detalles = [{ campo: 'cupos', mensaje: 'Los cupos deben ser un número entero mayor que 0.' }];
      const servicioEventos = {
        crearEvento: jest.fn().mockRejectedValue(new AppError('Hay datos por corregir.', 400, 'DATOS_INVALIDOS', detalles)),
      };
      const { app, token } = crearApp(servicioEventos);

      const respuesta = await publicar(app, token, { ...cuerpo, cupos: 0 });

      expect(respuesta.status).toBe(400);
      expect(respuesta.body.error).toEqual({ codigo: 'DATOS_INVALIDOS', mensaje: 'Hay datos por corregir.', detalles });
    });
  });
});
