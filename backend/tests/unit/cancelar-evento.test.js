const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { AppError } = require('../../src/middlewares/errors');
const { crearServicioEventos } = require('../../src/services/eventos');

const AHORA = new Date('2026-12-11T10:00:00-05:00');

const activo = {
  id: '7',
  nombre: 'Taller de yoga',
  descripcion: null,
  fecha_hora: new Date('2026-12-20T15:00:00-05:00'),
  cupos: 20,
  estado: 'activo',
  creado_por_id: '1',
  creado_en: new Date('2026-12-01T09:00:00-05:00'),
};

function crearServicio({ cancelado = null, existente = null, ocupados = 0 } = {}) {
  const db = { query: jest.fn() };
  const eventos = {
    cancelar: jest.fn().mockResolvedValue(cancelado),
    buscarPorId: jest.fn().mockResolvedValue(existente),
  };
  const inscripciones = { contarActivasPorEvento: jest.fn().mockResolvedValue(ocupados) };
  const auditoria = { registrar: jest.fn() };
  const servicio = crearServicioEventos({
    db, eventos, inscripciones, auditoria, enTransaccion: (cliente, operacion) => operacion(cliente), ahora: () => AHORA,
  });
  return { servicio, db, eventos, auditoria };
}

describe('servicio cancelarEvento', () => {
  test('válido: cancela un evento activo y futuro y conserva sus cupos ocupados', async () => {
    const { servicio, db, eventos, auditoria } = crearServicio({ cancelado: { ...activo, estado: 'cancelado' }, ocupados: 3 });

    const evento = await servicio.cancelarEvento('7', '42');

    expect(eventos.cancelar).toHaveBeenCalledWith(db, '7', AHORA);
    expect(auditoria.registrar).toHaveBeenCalledWith(db, {
      actor_id: '42', accion: 'evento.cancelar', entidad_id: '7', origen: 'administrativa',
    });
    expect(evento).toMatchObject({ id: '7', estado: 'cancelado', cupos_ocupados: 3, cupos_restantes: 17 });
    expect(evento).not.toHaveProperty('creado_por_id');
  });

  test('rechazo: un evento que no existe responde 404', async () => {
    const { servicio } = crearServicio();

    await expect(servicio.cancelarEvento('99')).rejects.toMatchObject({
      status: 404,
      codigo: 'EVENTO_NO_ENCONTRADO',
      message: 'El evento no existe.',
    });
  });

  test('rechazo: un evento ya cancelado responde 409', async () => {
    const { servicio } = crearServicio({ existente: { ...activo, estado: 'cancelado' } });

    await expect(servicio.cancelarEvento('7')).rejects.toMatchObject({
      status: 409,
      codigo: 'EVENTO_YA_CANCELADO',
      message: 'Este evento ya fue cancelado.',
    });
  });

  test('límite: un evento activo que ya ocurrió no se cancela', async () => {
    const { servicio } = crearServicio({ existente: { ...activo, fecha_hora: AHORA } });

    await expect(servicio.cancelarEvento('7')).rejects.toMatchObject({
      status: 409,
      codigo: 'EVENTO_NO_DISPONIBLE',
      message: 'Este evento ya ocurrió.',
    });
  });
});

describe('DELETE /api/eventos/:id', () => {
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

  function cancelar(app, token, id) {
    return request(app).delete(`/api/eventos/${id}`).set('Authorization', `Bearer ${token}`);
  }

  test('el administrador cancela: 200 sin caché con el evento cancelado', async () => {
    const evento = { id: '7', estado: 'cancelado' };
    const servicioEventos = { cancelarEvento: jest.fn().mockResolvedValue(evento) };
    const { app, token } = crearApp(servicioEventos);

    const respuesta = await cancelar(app, token, '7');

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.body).toEqual({ evento });
    expect(servicioEventos.cancelarEvento).toHaveBeenCalledWith('7', '42');
  });

  test.each(['paciente', 'profesional'])('un %s no puede cancelar eventos: 403', async (rol) => {
    const servicioEventos = { cancelarEvento: jest.fn() };
    const { app, token } = crearApp(servicioEventos, rol);

    const respuesta = await cancelar(app, token, '7');

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
    expect(servicioEventos.cancelarEvento).not.toHaveBeenCalled();
  });

  test('un identificador inválido responde 400 sin llamar al servicio', async () => {
    const servicioEventos = { cancelarEvento: jest.fn() };
    const { app, token } = crearApp(servicioEventos);

    const respuesta = await cancelar(app, token, '0');

    expect(respuesta.status).toBe(400);
    expect(servicioEventos.cancelarEvento).not.toHaveBeenCalled();
  });

  test('los errores del servicio llegan con su estado y mensaje', async () => {
    const servicioEventos = {
      cancelarEvento: jest.fn().mockRejectedValue(new AppError('Este evento ya fue cancelado.', 409, 'EVENTO_YA_CANCELADO')),
    };
    const { app, token } = crearApp(servicioEventos);

    const respuesta = await cancelar(app, token, '7');

    expect(respuesta.status).toBe(409);
    expect(respuesta.body.error).toEqual({ codigo: 'EVENTO_YA_CANCELADO', mensaje: 'Este evento ya fue cancelado.' });
  });
});
