const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { AppError } = require('../../src/middlewares/errors');
const { crearServicioEventos } = require('../../src/services/eventos');

const AHORA = new Date('2026-12-11T10:00:00-05:00');

const actual = {
  id: '7',
  nombre: 'Taller de yoga',
  descripcion: 'Trae ropa cómoda.',
  fecha_hora: new Date('2026-12-20T15:00:00-05:00'),
  cupos: 20,
  estado: 'activo',
  creado_por_id: '1',
  creado_en: new Date('2026-12-01T09:00:00-05:00'),
};

function crearServicio({ evento = actual, ocupados = 0 } = {}) {
  const db = { query: jest.fn() };
  const cliente = { query: jest.fn() };
  const eventos = {
    bloquearPorId: jest.fn().mockResolvedValue(evento),
    actualizar: jest.fn(async (_db, id, datos) => ({ ...actual, id, ...datos })),
  };
  const inscripciones = { contarActivasPorEvento: jest.fn().mockResolvedValue(ocupados) };
  const enTransaccion = jest.fn(async (_db, operacion) => operacion(cliente));
  const servicio = crearServicioEventos({
    db, eventos, inscripciones, enTransaccion, auditoria: { registrar: jest.fn() }, ahora: () => AHORA,
  });
  return { servicio, db, cliente, eventos, enTransaccion };
}

async function esperarRechazo(promesa, esperado, eventos) {
  await expect(promesa).rejects.toMatchObject(esperado);
  expect(eventos.actualizar).not.toHaveBeenCalled();
}

describe('servicio editarEvento', () => {
  describe('válido', () => {
    test('cambia solo lo que llega y conserva el resto, dentro de una transacción con bloqueo', async () => {
      const { servicio, db, cliente, eventos, enTransaccion } = crearServicio({ ocupados: 4 });

      const evento = await servicio.editarEvento('7', { nombre: '  Yoga al aire libre  ' });

      expect(enTransaccion).toHaveBeenCalledWith(db, expect.any(Function));
      expect(eventos.bloquearPorId).toHaveBeenCalledWith(cliente, '7');
      expect(eventos.actualizar).toHaveBeenCalledWith(cliente, '7', {
        nombre: 'Yoga al aire libre',
        descripcion: 'Trae ropa cómoda.',
        fecha_hora: actual.fecha_hora,
        cupos: 20,
      });
      expect(evento).toMatchObject({ nombre: 'Yoga al aire libre', cupos_ocupados: 4, cupos_restantes: 16 });
      expect(evento).not.toHaveProperty('creado_por_id');
    });

    test('la fecha sin zona se entiende en hora de Bogotá y la descripción null se borra', async () => {
      const { servicio, eventos } = crearServicio();

      await servicio.editarEvento('7', { fecha_hora: '2026-12-22T09:30', descripcion: null });

      expect(eventos.actualizar).toHaveBeenCalledWith(expect.anything(), '7', expect.objectContaining({
        fecha_hora: new Date('2026-12-22T14:30:00.000Z'),
        descripcion: null,
      }));
    });

    test('límite: los cupos pueden bajar justo hasta las inscripciones activas', async () => {
      const { servicio, eventos } = crearServicio({ ocupados: 5 });

      const evento = await servicio.editarEvento('7', { cupos: 5 });

      expect(eventos.actualizar).toHaveBeenCalledWith(expect.anything(), '7', expect.objectContaining({ cupos: 5 }));
      expect(evento).toMatchObject({ cupos: 5, cupos_ocupados: 5, cupos_restantes: 0 });
    });
  });

  describe('rechazo', () => {
    test('los cupos no pueden quedar por debajo de las inscripciones activas (regla 3)', async () => {
      const { servicio, eventos } = crearServicio({ ocupados: 5 });

      await esperarRechazo(servicio.editarEvento('7', { cupos: 4 }), {
        status: 409,
        codigo: 'CUPOS_MENORES_QUE_INSCRITOS',
        message: 'Los cupos no pueden ser menos que las 5 inscripciones activas.',
      }, eventos);
    });

    test('sin ningún dato para cambiar responde 400 sin abrir la transacción', async () => {
      const { servicio, eventos, enTransaccion } = crearServicio();

      await esperarRechazo(servicio.editarEvento('7', {}), { status: 400, codigo: 'DATOS_INVALIDOS' }, eventos);
      expect(enTransaccion).not.toHaveBeenCalled();
    });

    test('reúne los errores de los campos recibidos, con los mismos mensajes que al crear', async () => {
      const { servicio, eventos } = crearServicio();

      await esperarRechazo(servicio.editarEvento('7', { nombre: '   ', cupos: 0, fecha_hora: '2026-12-01T10:00' }), {
        status: 400,
        codigo: 'DATOS_INVALIDOS',
        detalles: [
          { campo: 'nombre', mensaje: 'Escribe el nombre del evento.' },
          { campo: 'cupos', mensaje: 'Los cupos deben ser un número entero mayor que 0.' },
          { campo: 'fecha_hora', mensaje: 'La fecha del evento debe ser futura.' },
        ],
      }, eventos);
    });

    test('un evento que no existe responde 404', async () => {
      const { servicio, eventos } = crearServicio({ evento: null });

      await esperarRechazo(servicio.editarEvento('99', { cupos: 30 }), {
        status: 404,
        codigo: 'EVENTO_NO_ENCONTRADO',
      }, eventos);
    });

    test('un evento cancelado no se edita (decisión 2)', async () => {
      const { servicio, eventos } = crearServicio({ evento: { ...actual, estado: 'cancelado' } });

      await esperarRechazo(servicio.editarEvento('7', { cupos: 30 }), {
        status: 409,
        codigo: 'EVENTO_NO_DISPONIBLE',
        message: 'Este evento fue cancelado.',
      }, eventos);
    });

    test('límite: un evento que empieza justo ahora ya ocurrió y no se edita (decisión 1)', async () => {
      const { servicio, eventos } = crearServicio({ evento: { ...actual, fecha_hora: AHORA } });

      await esperarRechazo(servicio.editarEvento('7', { cupos: 30 }), {
        status: 409,
        codigo: 'EVENTO_NO_DISPONIBLE',
        message: 'Este evento ya ocurrió.',
      }, eventos);
    });
  });
});

describe('PATCH /api/eventos/:id', () => {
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

  function editar(app, token, id, cuerpo) {
    return request(app).patch(`/api/eventos/${id}`).set('Authorization', `Bearer ${token}`).send(cuerpo);
  }

  test('el administrador edita: 200 sin caché y descarta los campos no editables', async () => {
    const evento = { id: '7', nombre: 'Yoga', cupos: 30 };
    const servicioEventos = { editarEvento: jest.fn().mockResolvedValue(evento) };
    const { app, token } = crearApp(servicioEventos);

    const respuesta = await editar(app, token, '7', { cupos: '30', estado: 'cancelado', creado_por_id: '1', id: '9' });

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.body).toEqual({ evento });
    expect(servicioEventos.editarEvento).toHaveBeenCalledWith('7', { cupos: 30 }, '42');
  });

  test.each(['paciente', 'profesional'])('un %s no puede editar eventos: 403', async (rol) => {
    const servicioEventos = { editarEvento: jest.fn() };
    const { app, token } = crearApp(servicioEventos, rol);

    const respuesta = await editar(app, token, '7', { cupos: 30 });

    expect(respuesta.status).toBe(403);
    expect(servicioEventos.editarEvento).not.toHaveBeenCalled();
  });

  test('tipos inválidos responden 400 sin llamar al servicio', async () => {
    const servicioEventos = { editarEvento: jest.fn() };
    const { app, token } = crearApp(servicioEventos);

    const respuesta = await editar(app, token, '7', { cupos: 'muchos' });

    expect(respuesta.status).toBe(400);
    expect(servicioEventos.editarEvento).not.toHaveBeenCalled();
  });

  test('los errores del servicio llegan con su estado y mensaje', async () => {
    const error = new AppError('Los cupos no pueden ser menos que las 5 inscripciones activas.', 409, 'CUPOS_MENORES_QUE_INSCRITOS');
    const servicioEventos = { editarEvento: jest.fn().mockRejectedValue(error) };
    const { app, token } = crearApp(servicioEventos);

    const respuesta = await editar(app, token, '7', { cupos: 4 });

    expect(respuesta.status).toBe(409);
    expect(respuesta.body.error.codigo).toBe('CUPOS_MENORES_QUE_INSCRITOS');
  });
});
