const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { crearServicioInscripciones } = require('../../src/services/inscripciones');

const FECHA = new Date('2026-12-20T15:00:00-05:00');

function fila(cambios = {}) {
  return {
    id: '100',
    evento_id: '7',
    usuario_id: '42',
    estado: 'activa',
    origen: 'autogestion',
    inscrita_por_id: '42',
    cancelada_por_id: null,
    cancelada_en: null,
    creada_en: new Date('2026-12-08T10:00:00-05:00'),
    evento_nombre: 'Taller de yoga',
    evento_fecha_hora: FECHA,
    evento_estado: 'activo',
    ...cambios,
  };
}

describe('servicio listarInscripciones', () => {
  function crearServicio(filas = [fila()]) {
    const db = { query: jest.fn() };
    const inscripciones = { listar: jest.fn().mockResolvedValue(filas) };
    return { servicio: crearServicioInscripciones({ pool: db, inscripciones }), db, inscripciones };
  }

  const paciente = { id: '42', rol: 'paciente' };
  const admin = { id: '1', rol: 'administrador' };

  describe('válido', () => {
    test('devuelve cada inscripción con los datos de su evento', async () => {
      const { servicio } = crearServicio();

      await expect(servicio.listarInscripciones({ solicitante: paciente })).resolves.toEqual([{
        id: '100',
        estado: 'activa',
        origen: 'autogestion',
        usuario_id: '42',
        inscrita_por_id: '42',
        cancelada_por_id: null,
        cancelada_en: null,
        creada_en: new Date('2026-12-08T10:00:00-05:00'),
        evento: { id: '7', nombre: 'Taller de yoga', fecha_hora: FECHA, estado: 'activo' },
      }]);
    });

    test('las de un evento cancelado quedan marcadas con el estado del evento', async () => {
      const { servicio } = crearServicio([fila({ evento_estado: 'cancelado' })]);
      const [inscripcion] = await servicio.listarInscripciones({ solicitante: paciente });
      expect(inscripcion.evento.estado).toBe('cancelado');
      expect(inscripcion.estado).toBe('activa');
    });

    test('un paciente solo consulta las suyas', async () => {
      const { servicio, db, inscripciones } = crearServicio();
      await servicio.listarInscripciones({ solicitante: paciente, filtros: { estado: 'activa' } });
      expect(inscripciones.listar).toHaveBeenCalledWith(db, { usuario_id: '42', evento_id: undefined, estado: 'activa' });
    });

    test('un paciente puede indicar su propio id', async () => {
      const { servicio, inscripciones } = crearServicio();
      await servicio.listarInscripciones({ solicitante: paciente, filtros: { usuario_id: '42' } });
      expect(inscripciones.listar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ usuario_id: '42' }));
    });

    test('el administrador sin filtros consulta todas', async () => {
      const { servicio, inscripciones } = crearServicio();
      await servicio.listarInscripciones({ solicitante: admin });
      expect(inscripciones.listar).toHaveBeenCalledWith(expect.anything(), {
        usuario_id: undefined,
        evento_id: undefined,
        estado: undefined,
      });
    });

    test('el administrador puede filtrar por persona, evento y estado', async () => {
      const { servicio, inscripciones } = crearServicio();
      await servicio.listarInscripciones({
        solicitante: admin,
        filtros: { usuario_id: '42', evento_id: '7', estado: 'cancelada' },
      });
      expect(inscripciones.listar).toHaveBeenCalledWith(expect.anything(), {
        usuario_id: '42',
        evento_id: '7',
        estado: 'cancelada',
      });
    });

    test('sin inscripciones devuelve una lista vacía', async () => {
      const { servicio } = crearServicio([]);
      await expect(servicio.listarInscripciones({ solicitante: paciente })).resolves.toEqual([]);
    });
  });

  describe('rechazo', () => {
    test('un paciente no puede consultar las de otra persona', async () => {
      const { servicio, inscripciones } = crearServicio();
      await expect(servicio.listarInscripciones({ solicitante: paciente, filtros: { usuario_id: '31' } }))
        .rejects.toMatchObject({ status: 403, codigo: 'TITULAR_NO_PERMITIDO' });
      expect(inscripciones.listar).not.toHaveBeenCalled();
    });
  });
});

describe('GET /api/inscripciones', () => {
  const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-de-prueba' };
  const resultado = [{ id: '100', estado: 'activa', evento: { id: '7', estado: 'cancelado' } }];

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

  const consultar = (app, token, ruta = '/api/inscripciones') =>
    request(app).get(ruta).set('Authorization', `Bearer ${token}`);

  test.each(['paciente', 'profesional', 'administrador'])('responde 200 sin caché a un %s', async (rol) => {
    const servicioInscripciones = { listarInscripciones: jest.fn().mockResolvedValue(resultado) };
    const { app, token } = crearApp(servicioInscripciones, { rol });

    const respuesta = await consultar(app, token);

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.body).toEqual({ inscripciones: resultado });
    expect(servicioInscripciones.listarInscripciones).toHaveBeenCalledWith({
      solicitante: expect.objectContaining({ id: '42', rol }),
      filtros: {},
    });
  });

  test('pasa los filtros válidos al servicio e ignora los desconocidos', async () => {
    const servicioInscripciones = { listarInscripciones: jest.fn().mockResolvedValue([]) };
    const { app, token } = crearApp(servicioInscripciones, { rol: 'administrador' });

    await consultar(app, token, '/api/inscripciones?usuario_id=31&evento_id=7&estado=cancelada&orden=x');

    expect(servicioInscripciones.listarInscripciones).toHaveBeenCalledWith({
      solicitante: expect.anything(),
      filtros: { usuario_id: '31', evento_id: '7', estado: 'cancelada' },
    });
  });

  test.each([
    ['usuario_id=abc', 'usuario_id', 'El identificador de la persona no es válido.'],
    ['evento_id=0', 'evento_id', 'El identificador del evento no es válido.'],
    ['estado=borrada', 'estado', 'El estado debe ser activa o cancelada.'],
    ['estado=activa&estado=cancelada', 'estado', 'El estado debe ser activa o cancelada.'],
  ])('con %s responde 400 sin llamar al servicio', async (consulta, campo, mensaje) => {
    const servicioInscripciones = { listarInscripciones: jest.fn() };
    const { app, token } = crearApp(servicioInscripciones, { rol: 'administrador' });

    const respuesta = await consultar(app, token, `/api/inscripciones?${consulta}`);

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error).toMatchObject({ codigo: 'DATOS_INVALIDOS', detalles: [{ campo, mensaje }] });
    expect(servicioInscripciones.listarInscripciones).not.toHaveBeenCalled();
  });

  test('sin sesión responde 401', async () => {
    const servicioInscripciones = { listarInscripciones: jest.fn() };
    const { app } = crearApp(servicioInscripciones);

    const respuesta = await request(app).get('/api/inscripciones');

    expect(respuesta.status).toBe(401);
    expect(servicioInscripciones.listarInscripciones).not.toHaveBeenCalled();
  });

  test('si debe cambiar la contraseña responde 403', async () => {
    const servicioInscripciones = { listarInscripciones: jest.fn() };
    const { app, token } = crearApp(servicioInscripciones, { debe_cambiar_contrasena: true });

    const respuesta = await consultar(app, token);

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
    expect(servicioInscripciones.listarInscripciones).not.toHaveBeenCalled();
  });
});
