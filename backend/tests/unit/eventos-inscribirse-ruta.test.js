const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { AppError } = require('../../src/middlewares/errors');

const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-de-prueba' };

const inscripcion = {
  id: '100',
  evento_id: '7',
  usuario_id: '42',
  estado: 'activa',
  origen: 'autogestion',
  inscrita_por_id: '42',
  cancelada_por_id: null,
  cancelada_en: null,
  creada_en: '2026-12-08T15:00:00.000Z',
};

function crearApp(servicioInscripciones, { rol = 'paciente', debe_cambiar_contrasena = false } = {}) {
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
    servicioInscripciones,
  });
  const token = jwt.sign({ sub: '42' }, config.jwtSecret, { algorithm: 'HS256' });
  return { app, token };
}

function inscribir(app, token, ruta = '/api/eventos/7/inscripciones') {
  return request(app).post(ruta).set('Authorization', `Bearer ${token}`);
}

describe('POST /api/eventos/:id/inscripciones', () => {
  describe('válido', () => {
    test.each(['paciente', 'profesional', 'administrador'])('un %s se inscribe a sí mismo: 201 con la inscripción', async (rol) => {
      const servicioInscripciones = { inscribirse: jest.fn().mockResolvedValue(inscripcion) };
      const { app, token } = crearApp(servicioInscripciones, { rol });

      const respuesta = await inscribir(app, token).send({});

      expect(respuesta.status).toBe(201);
      expect(respuesta.headers['cache-control']).toBe('no-store');
      expect(respuesta.body).toEqual({ inscripcion });
      expect(servicioInscripciones.inscribirse).toHaveBeenCalledWith({
        eventoId: '7',
        titularId: '42',
        ejecutadaPorId: '42',
        origen: 'autogestion',
      });
    });

    test('funciona sin cuerpo en la petición', async () => {
      const servicioInscripciones = { inscribirse: jest.fn().mockResolvedValue(inscripcion) };
      const { app, token } = crearApp(servicioInscripciones);

      const respuesta = await inscribir(app, token);

      expect(respuesta.status).toBe(201);
      expect(servicioInscripciones.inscribirse).toHaveBeenCalledWith(expect.objectContaining({ titularId: '42' }));
    });

    test('el administrador inscribe a otra persona: queda como inscripción administrativa', async () => {
      const servicioInscripciones = { inscribirse: jest.fn().mockResolvedValue(inscripcion) };
      const { app, token } = crearApp(servicioInscripciones, { rol: 'administrador' });

      const respuesta = await inscribir(app, token).send({ titular_id: '31' });

      expect(respuesta.status).toBe(201);
      expect(servicioInscripciones.inscribirse).toHaveBeenCalledWith({
        eventoId: '7',
        titularId: '31',
        ejecutadaPorId: '42',
        origen: 'administrativa',
      });
    });

    test('indicar el propio id como titular sigue siendo autogestión', async () => {
      const servicioInscripciones = { inscribirse: jest.fn().mockResolvedValue(inscripcion) };
      const { app, token } = crearApp(servicioInscripciones);

      await inscribir(app, token).send({ titular_id: 42 });

      expect(servicioInscripciones.inscribirse).toHaveBeenCalledWith(expect.objectContaining({
        titularId: '42',
        origen: 'autogestion',
      }));
    });

    test('ignora los demás campos del cuerpo (usuario_id, origen, inscrita_por_id)', async () => {
      const servicioInscripciones = { inscribirse: jest.fn().mockResolvedValue(inscripcion) };
      const { app, token } = crearApp(servicioInscripciones);

      await inscribir(app, token).send({ usuario_id: '31', origen: 'administrativa', inscrita_por_id: '1' });

      expect(servicioInscripciones.inscribirse).toHaveBeenCalledWith({
        eventoId: '7',
        titularId: '42',
        ejecutadaPorId: '42',
        origen: 'autogestion',
      });
    });
  });

  describe('rechazo', () => {
    test.each(['paciente', 'profesional'])('un %s no puede inscribir a otra persona: 403', async (rol) => {
      const servicioInscripciones = { inscribirse: jest.fn() };
      const { app, token } = crearApp(servicioInscripciones, { rol });

      const respuesta = await inscribir(app, token).send({ titular_id: '31' });

      expect(respuesta.status).toBe(403);
      expect(respuesta.body.error).toEqual({
        codigo: 'TITULAR_NO_PERMITIDO',
        mensaje: 'No puedes actuar en nombre de otra persona.',
      });
      expect(servicioInscripciones.inscribirse).not.toHaveBeenCalled();
    });

    test.each([null, 'abc', 0, '007'])('con titular_id %p responde 400 sin llamar al servicio', async (titular) => {
      const servicioInscripciones = { inscribirse: jest.fn() };
      const { app, token } = crearApp(servicioInscripciones, { rol: 'administrador' });

      const respuesta = await inscribir(app, token).send({ titular_id: titular });

      expect(respuesta.status).toBe(400);
      expect(respuesta.body.error.codigo).toBe('TITULAR_INVALIDO');
      expect(servicioInscripciones.inscribirse).not.toHaveBeenCalled();
    });

    test('con un id de evento inválido responde 400 sin llamar al servicio', async () => {
      const servicioInscripciones = { inscribirse: jest.fn() };
      const { app, token } = crearApp(servicioInscripciones);

      const respuesta = await inscribir(app, token, '/api/eventos/abc/inscripciones').send({});

      expect(respuesta.status).toBe(400);
      expect(respuesta.body.error.detalles).toEqual([
        { campo: 'id', mensaje: 'El identificador del evento no es válido.' },
      ]);
      expect(servicioInscripciones.inscribirse).not.toHaveBeenCalled();
    });

    test('si el cuerpo no es un objeto responde 400', async () => {
      const servicioInscripciones = { inscribirse: jest.fn() };
      const { app, token } = crearApp(servicioInscripciones);

      const respuesta = await inscribir(app, token).send([1, 2]);

      expect(respuesta.status).toBe(400);
      expect(respuesta.body.error.codigo).toBe('DATOS_INVALIDOS');
      expect(servicioInscripciones.inscribirse).not.toHaveBeenCalled();
    });

    test('sin sesión responde 401', async () => {
      const servicioInscripciones = { inscribirse: jest.fn() };
      const { app } = crearApp(servicioInscripciones);

      const respuesta = await request(app).post('/api/eventos/7/inscripciones').send({});

      expect(respuesta.status).toBe(401);
      expect(servicioInscripciones.inscribirse).not.toHaveBeenCalled();
    });

    test('si debe cambiar la contraseña responde 403', async () => {
      const servicioInscripciones = { inscribirse: jest.fn() };
      const { app, token } = crearApp(servicioInscripciones, { debe_cambiar_contrasena: true });

      const respuesta = await inscribir(app, token).send({});

      expect(respuesta.status).toBe(403);
      expect(respuesta.body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
      expect(servicioInscripciones.inscribirse).not.toHaveBeenCalled();
    });

    test.each([
      ['sin cupos', 'Este evento ya no tiene cupos disponibles.', 'CUPOS_AGOTADOS', 409],
      ['duplicada', 'Ya tienes una inscripción activa en este evento.', 'INSCRIPCION_DUPLICADA', 409],
      ['evento cancelado', 'Este evento fue cancelado.', 'EVENTO_NO_DISPONIBLE', 409],
      ['evento pasado', 'Este evento ya ocurrió.', 'EVENTO_NO_DISPONIBLE', 409],
      ['evento inexistente', 'El evento no existe.', 'EVENTO_NO_ENCONTRADO', 404],
    ])('el rechazo del servicio (%s) llega con su mensaje', async (_caso, mensaje, codigo, status) => {
      const servicioInscripciones = {
        inscribirse: jest.fn().mockRejectedValue(new AppError(mensaje, status, codigo)),
      };
      const { app, token } = crearApp(servicioInscripciones);

      const respuesta = await inscribir(app, token).send({});

      expect(respuesta.status).toBe(status);
      expect(respuesta.body).toEqual({ error: { codigo, mensaje } });
    });
  });
});
