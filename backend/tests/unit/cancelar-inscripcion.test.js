const { crearServicioInscripciones } = require('../../src/services/inscripciones');

const PACIENTE = { id: '42', rol: 'paciente' };
const datos = { inscripcionId: '100', solicitante: PACIENTE };

const ACTIVA = { id: '100', evento_id: '7', usuario_id: '42', estado: 'activa' };

function crearDependencias({
  inscripcion = ACTIVA,
  evento = { id: '7', cupos: 20, estado: 'activo' },
  cancelar = jest.fn(async (_client, { id, cancelada_por_id }) => ({
    ...ACTIVA,
    id,
    estado: 'cancelada',
    cancelada_por_id,
    cancelada_en: new Date(),
  })),
} = {}) {
  const client = { query: jest.fn().mockResolvedValue({}), release: jest.fn() };
  const pool = { connect: jest.fn().mockResolvedValue(client) };
  const eventos = { bloquearPorId: jest.fn().mockResolvedValue(evento) };
  const inscripciones = { buscarPorId: jest.fn().mockResolvedValue(inscripcion), cancelar };
  const servicio = crearServicioInscripciones({ pool, eventos, inscripciones, auditoria: { registrar: jest.fn() } });
  const sentencias = () => client.query.mock.calls.map(([sql]) => sql);

  return { servicio, client, eventos, inscripciones, sentencias };
}

describe('servicio cancelarInscripcion', () => {
  describe('válido', () => {
    test('cancela la inscripción activa, guarda quién la canceló y confirma', async () => {
      const { servicio, inscripciones, client, sentencias } = crearDependencias();

      await expect(servicio.cancelarInscripcion(datos)).resolves.toMatchObject({
        id: '100',
        estado: 'cancelada',
        cancelada_por_id: '42',
      });
      expect(inscripciones.cancelar).toHaveBeenCalledWith(client, { id: '100', cancelada_por_id: '42' });
      expect(sentencias()).toEqual(['BEGIN', 'COMMIT']);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    test('guarda al administrador cuando cancela la inscripción de otra persona', async () => {
      const { servicio, inscripciones } = crearDependencias();
      await servicio.cancelarInscripcion({ inscripcionId: '100', solicitante: { id: '1', rol: 'administrador' } });
      expect(inscripciones.cancelar).toHaveBeenCalledWith(expect.anything(), { id: '100', cancelada_por_id: '1' });
    });

    test('un profesional cancela su propia inscripción', async () => {
      const { servicio, inscripciones } = crearDependencias();
      await servicio.cancelarInscripcion({ inscripcionId: '100', solicitante: { id: '42', rol: 'profesional' } });
      expect(inscripciones.cancelar).toHaveBeenCalledWith(expect.anything(), { id: '100', cancelada_por_id: '42' });
    });

    test('bloquea el evento de la inscripción antes de cancelarla', async () => {
      // Cancelar libera un cupo: igual que inscribirse, se serializa con el bloqueo del evento.
      const { servicio, eventos, inscripciones } = crearDependencias();
      await servicio.cancelarInscripcion(datos);
      expect(eventos.bloquearPorId).toHaveBeenCalledWith(expect.anything(), '7');
      const bloqueo = eventos.bloquearPorId.mock.invocationCallOrder[0];
      const cancelacion = inscripciones.cancelar.mock.invocationCallOrder[0];
      expect(bloqueo).toBeLessThan(cancelacion);
    });
  });

  describe('rechazo', () => {
    async function esperarRechazo(opciones, esperado) {
      const deps = crearDependencias(opciones);
      await expect(deps.servicio.cancelarInscripcion(datos)).rejects.toMatchObject(esperado);
      expect(deps.sentencias()).toEqual(['BEGIN', 'ROLLBACK']);
      expect(deps.client.release).toHaveBeenCalledTimes(1);
      return deps;
    }

    test('si la inscripción no existe', async () => {
      const deps = await esperarRechazo({ inscripcion: null }, {
        status: 404,
        codigo: 'INSCRIPCION_NO_ENCONTRADA',
        message: 'La inscripción no existe.',
      });
      expect(deps.inscripciones.cancelar).not.toHaveBeenCalled();
    });

    test('si la inscripción es de otra persona responde 404, igual que si no existiera', async () => {
      const deps = await esperarRechazo({ inscripcion: { ...ACTIVA, usuario_id: '31' } }, {
        status: 404,
        codigo: 'INSCRIPCION_NO_ENCONTRADA',
        message: 'La inscripción no existe.',
      });
      expect(deps.eventos.bloquearPorId).not.toHaveBeenCalled();
      expect(deps.inscripciones.cancelar).not.toHaveBeenCalled();
    });

    test('si la inscripción ya estaba cancelada', async () => {
      const deps = await esperarRechazo({ inscripcion: { ...ACTIVA, estado: 'cancelada' } }, {
        status: 409,
        codigo: 'INSCRIPCION_YA_CANCELADA',
        message: 'Esta inscripción ya fue cancelada.',
      });
      expect(deps.inscripciones.cancelar).not.toHaveBeenCalled();
    });

    test('si el evento está cancelado, la inscripción no se modifica (decisión 2)', async () => {
      const deps = await esperarRechazo({ evento: { id: '7', cupos: 20, estado: 'cancelado' } }, {
        status: 409,
        codigo: 'EVENTO_NO_DISPONIBLE',
        message: 'Este evento fue cancelado.',
      });
      expect(deps.inscripciones.cancelar).not.toHaveBeenCalled();
    });

    test('si otra petición la canceló mientras esta esperaba el bloqueo', async () => {
      // La lectura vio "activa", pero el UPDATE ya no la encuentra activa y devuelve null.
      await esperarRechazo({ cancelar: jest.fn().mockResolvedValue(null) }, {
        status: 409,
        codigo: 'INSCRIPCION_YA_CANCELADA',
        message: 'Esta inscripción ya fue cancelada.',
      });
    });

    test('un error inesperado de la base se propaga sin cambiarlo', async () => {
      const falla = new Error('conexión perdida');
      const deps = crearDependencias({ cancelar: jest.fn().mockRejectedValue(falla) });
      await expect(deps.servicio.cancelarInscripcion(datos)).rejects.toBe(falla);
      expect(deps.sentencias()).toEqual(['BEGIN', 'ROLLBACK']);
    });
  });

  describe('límite', () => {
    test('ya cancelada y con el evento cancelado: informa que la inscripción ya fue cancelada', async () => {
      const deps = crearDependencias({
        inscripcion: { ...ACTIVA, estado: 'cancelada' },
        evento: { id: '7', cupos: 20, estado: 'cancelado' },
      });
      await expect(deps.servicio.cancelarInscripcion(datos)).rejects.toMatchObject({
        codigo: 'INSCRIPCION_YA_CANCELADA',
      });
    });
  });
});

describe('DELETE /api/inscripciones/:id', () => {
  const jwt = require('jsonwebtoken');
  const request = require('supertest');
  const { createApp } = require('../../src/app');
  const { AppError } = require('../../src/middlewares/errors');

  const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-de-prueba' };
  const cancelada = { ...ACTIVA, estado: 'cancelada', cancelada_por_id: '42', cancelada_en: '2026-12-10T15:00:00.000Z' };

  function crearApp(servicioInscripciones, { rol = 'paciente', debe_cambiar_contrasena = false } = {}) {
    const usuariosRepository = {
      buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({ id: '42', rol, activo: true, debe_cambiar_contrasena }),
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

  const borrar = (app, token, id = '100') =>
    request(app).delete(`/api/inscripciones/${id}`).set('Authorization', `Bearer ${token}`);

  test.each(['paciente', 'profesional', 'administrador'])('un %s cancela: 200 sin caché con la inscripción cancelada', async (rol) => {
    const servicioInscripciones = { cancelarInscripcion: jest.fn().mockResolvedValue(cancelada) };
    const { app, token } = crearApp(servicioInscripciones, { rol });

    const respuesta = await borrar(app, token);

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.body).toEqual({ inscripcion: cancelada });
    expect(servicioInscripciones.cancelarInscripcion).toHaveBeenCalledWith({
      inscripcionId: '100',
      solicitante: expect.objectContaining({ id: '42', rol }),
    });
  });

  test.each(['abc', '0', '007'])('con el identificador "%s" responde 400 sin llamar al servicio', async (id) => {
    const servicioInscripciones = { cancelarInscripcion: jest.fn() };
    const { app, token } = crearApp(servicioInscripciones);

    const respuesta = await borrar(app, token, id);

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.detalles).toEqual([
      { campo: 'id', mensaje: 'El identificador de la inscripción no es válido.' },
    ]);
    expect(servicioInscripciones.cancelarInscripcion).not.toHaveBeenCalled();
  });

  test.each([
    ['ajena o inexistente', 'La inscripción no existe.', 'INSCRIPCION_NO_ENCONTRADA', 404],
    ['ya cancelada', 'Esta inscripción ya fue cancelada.', 'INSCRIPCION_YA_CANCELADA', 409],
    ['evento cancelado', 'Este evento fue cancelado.', 'EVENTO_NO_DISPONIBLE', 409],
  ])('el rechazo del servicio (%s) llega con su mensaje', async (_caso, mensaje, codigo, status) => {
    const servicioInscripciones = { cancelarInscripcion: jest.fn().mockRejectedValue(new AppError(mensaje, status, codigo)) };
    const { app, token } = crearApp(servicioInscripciones);

    const respuesta = await borrar(app, token);

    expect(respuesta.status).toBe(status);
    expect(respuesta.body).toEqual({ error: { codigo, mensaje } });
  });

  test('sin sesión responde 401', async () => {
    const servicioInscripciones = { cancelarInscripcion: jest.fn() };
    const { app } = crearApp(servicioInscripciones);

    const respuesta = await request(app).delete('/api/inscripciones/100');

    expect(respuesta.status).toBe(401);
    expect(servicioInscripciones.cancelarInscripcion).not.toHaveBeenCalled();
  });

  test('si debe cambiar la contraseña responde 403', async () => {
    const servicioInscripciones = { cancelarInscripcion: jest.fn() };
    const { app, token } = crearApp(servicioInscripciones, { debe_cambiar_contrasena: true });

    const respuesta = await borrar(app, token);

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
    expect(servicioInscripciones.cancelarInscripcion).not.toHaveBeenCalled();
  });
});
