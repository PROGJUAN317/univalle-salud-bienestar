jest.mock('../../src/repositories/citas', () => ({
  listar: jest.fn(),
  buscarParaConsultaPorId: jest.fn(),
}));
jest.mock('../../src/services/agendar-cita', () => ({
  agendarCita: jest.fn(),
}));
jest.mock('../../src/services/reprogramar-cita', () => ({
  reprogramarCita: jest.fn(),
}));
jest.mock('../../src/services/cancelar-cita', () => ({
  cancelarCita: jest.fn(),
}));

const citasRepository = require('../../src/repositories/citas');
const { agendarCita: agendarCitaServicio } = require('../../src/services/agendar-cita');
const { reprogramarCita: reprogramarCitaServicio } = require('../../src/services/reprogramar-cita');
const { cancelarCita: cancelarCitaServicio } = require('../../src/services/cancelar-cita');
const { AppError, errorHandler } = require('../../src/middlewares/errors');
const { crearServicioCitas, esErrorBaseDatos } = require('../../src/services/citas');

const db = {};
const auditoria = { registrar: jest.fn() };
// La transacción simulada entrega el mismo objeto como cliente.
const enTransaccion = (cliente, operacion) => operacion(cliente);
const AHORA = new Date('2026-12-01T10:00:00-05:00');
const citaConAlcance = {
  id: '80',
  paciente_id: '10',
  profesional_usuario_id: '22',
  profesional_id: '30',
  estado: 'activa',
};
const CODIGOS_503 = [
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '08007',
  '08P01',
  '57P01',
  '57P02',
  '57P03',
  '53300',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
];

beforeEach(() => {
  jest.clearAllMocks();
  citasRepository.listar.mockResolvedValue({ datos: [], total: 0 });
  citasRepository.buscarParaConsultaPorId.mockResolvedValue(citaConAlcance);
  agendarCitaServicio.mockResolvedValue({ validar: true, cita: { id: '80' } });
  reprogramarCitaServicio.mockResolvedValue({ validar: true, cita: { id: '80' } });
  cancelarCitaServicio.mockResolvedValue({ validar: true, cita: { id: '80', estado: 'cancelada' } });
});

describe('servicio de citas', () => {
  test('mapea una fecha pasada al error 400 documentado', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });
    agendarCitaServicio.mockResolvedValue({
      validar: false,
      mensaje: 'La fecha y hora de inicio debe ser posterior al momento actual.',
      codigo: 'FECHA_EN_EL_PASADO',
    });

    await expect(servicio.agendar({})).rejects.toMatchObject({
      status: 400,
      codigo: 'FECHA_EN_EL_PASADO',
    });
    expect(agendarCitaServicio).toHaveBeenCalledWith(db, {}, AHORA);
  });

  test('lista con paginación predeterminada y devuelve el total', async () => {
    const servicio = crearServicioCitas({ db });
    citasRepository.listar.mockResolvedValue({ datos: [{ id: '1' }], total: 51 });

    await expect(servicio.listar({ id: '10', rol: 'paciente' }, {})).resolves.toEqual({
      datos: [{ id: '1' }],
      pagina: 1,
      limite: 50,
      total: 51,
    });
    expect(citasRepository.listar).toHaveBeenCalledWith(db, {
      pacienteId: '10',
      desde: undefined,
      hasta: undefined,
      hastaExclusiva: false,
      limite: 50,
      offset: 0,
    });
  });

  test('calcula la semana de lunes a domingo en America/Bogota', async () => {
    const servicio = crearServicioCitas({
      db,
      ahora: () => new Date('2026-03-04T12:00:00Z'),
    });

    await expect(
      servicio.listarCronograma({ id: '22', rol: 'profesional' })
    ).resolves.toEqual([]);

    expect(citasRepository.listar).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        profesionalUsuarioId: '22',
        incluirCitasComoPaciente: false,
        desde: new Date('2026-03-02T05:00:00Z'),
        hasta: new Date('2026-03-09T05:00:00Z'),
        hastaExclusiva: true,
        limite: null,
        offset: 0,
      })
    );
  });

  test('autoriza la reprogramación con el mismo alcance de consulta y pasa el rol profesional', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });

    await expect(
      servicio.reprogramar({ id: '22', rol: 'profesional' }, {
        citaId: '80',
        nuevoInicio: '2026-12-12T19:00:00-05:00',
        motivo: 'Cambio de disponibilidad',
      })
    ).resolves.toEqual({ id: '80' });

    expect(reprogramarCitaServicio).toHaveBeenCalledWith(db, {
      citaId: '80',
      ejecutorId: '22',
      ejecutorEsProfesional: true,
      nuevoInicio: '2026-12-12T19:00:00-05:00',
      motivo: 'Cambio de disponibilidad',
    }, AHORA);
  });

  test('un profesional como paciente no se considera profesional asignado para el motivo', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });

    await servicio.reprogramar({ id: '10', rol: 'profesional' }, {
      citaId: '80',
      nuevoInicio: '2026-12-12T19:00:00-05:00',
    });

    expect(reprogramarCitaServicio).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ ejecutorEsProfesional: false }),
      AHORA
    );
  });

  test('responde 404 si la cita está fuera del alcance sin llamar al servicio', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });

    await expect(
      servicio.reprogramar({ id: '99', rol: 'paciente' }, {
        citaId: '80',
        nuevoInicio: '2026-12-12T19:00:00-05:00',
      })
    ).rejects.toMatchObject({ status: 404, codigo: 'CITA_NO_ENCONTRADA' });
    expect(reprogramarCitaServicio).not.toHaveBeenCalled();
  });

  test.each([
    ['23514', 400, 'DATOS_INVALIDOS'],
    ['57P01', 503, 'BASE_DATOS_NO_DISPONIBLE'],
  ])('traduce el error PostgreSQL %s sin exponerlo como 500', async (codigo, status, codigoApi) => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });
    reprogramarCitaServicio.mockRejectedValue(
      Object.assign(new Error('database error'), { code: codigo })
    );

    await expect(
      servicio.reprogramar({ id: '10', rol: 'paciente' }, {
        citaId: '80',
        nuevoInicio: '2026-12-12T19:00:00-05:00',
      })
    ).rejects.toMatchObject({
      status,
      codigo: codigoApi,
    });
  });

  test.each(CODIGOS_503)('clasifica %s como error de conexión', (codigo) => {
    expect(esErrorBaseDatos({ code: codigo })).toBe(true);
  });

  test.each(['42703', '22P02', '42601', undefined])(
    'clasifica %s como error de aplicación y no como conexión',
    (codigo) => {
      const error = new Error('database error');
      if (codigo !== undefined) error.code = codigo;
      expect(esErrorBaseDatos(error)).toBe(false);
    }
  );

  test.each([
    ...CODIGOS_503.map((codigo) => [codigo, 503]),
    ['42703', 500],
    ['22P02', 500],
    ['42601', 500],
    ['sin código', 500, null],
  ])('responde %s con HTTP %i', async (nombre, status, codigo = nombre) => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });
    const error = new Error('database error');
    if (codigo !== null) error.code = codigo;
    reprogramarCitaServicio.mockRejectedValue(error);

    const errorDeServicio = await servicio.reprogramar(
      { id: '10', rol: 'paciente' },
      { citaId: '80', nuevoInicio: '2026-12-12T19:00:00-05:00' }
    ).then(
      () => {
        throw new Error('La reprogramación debía fallar.');
      },
      (errorCapturado) => errorCapturado
    );
    const logger = { error: jest.fn() };
    const respuesta = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    errorHandler({ logger })(
      errorDeServicio,
      { originalUrl: '/api/citas/80/reprogramar' },
      respuesta,
      jest.fn()
    );

    expect(respuesta.status).toHaveBeenCalledWith(status);
  });

  test('un error de programación llega al manejador, responde 500 y queda registrado', () => {
    const error = new Error('undefined column');
    error.code = '42703';
    const logger = { error: jest.fn() };
    const respuesta = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    errorHandler({ logger })(
      error,
      { originalUrl: '/api/citas/80/reprogramar' },
      respuesta,
      jest.fn()
    );

    expect(respuesta.status).toHaveBeenCalledWith(500);
    expect(respuesta.json).toHaveBeenCalledWith({
      error: {
        codigo: 'ERROR_INTERNO',
        mensaje: 'Ocurrió un error inesperado. Intenta de nuevo.',
      },
    });
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        err: expect.objectContaining({ message: 'undefined column' }),
        url: '/api/citas/80/reprogramar',
      }),
      'Error no controlado'
    );
  });

  test('mapea una cita iniciada a 409', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });
    reprogramarCitaServicio.mockResolvedValue({
      validar: false,
      mensaje: 'No se puede reprogramar una cita que ya comenzó.',
      codigo: 'CITA_YA_OCURRIO',
    });

    await expect(
      servicio.reprogramar({ id: '10', rol: 'paciente' }, {
        citaId: '80',
        nuevoInicio: '2026-12-12T19:00:00-05:00',
      })
    ).rejects.toMatchObject({ status: 409, codigo: 'CITA_YA_OCURRIO' });
  });

  test('conserva errores de aplicación al mapear errores de base de datos', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });
    const error = new AppError('No autorizada.', 404, 'CITA_NO_ENCONTRADA');
    citasRepository.buscarParaConsultaPorId.mockRejectedValue(error);

    await expect(
      servicio.reprogramar({ id: '10', rol: 'paciente' }, {
        citaId: '80',
        nuevoInicio: '2026-12-12T19:00:00-05:00',
      })
    ).rejects.toBe(error);
  });

  test('autoriza la cancelación del titular y pasa el motivo y ejecutor al servicio', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });
    const motivo = 'Solicitud de cancelación';
    const citaCancelada = { id: '80', estado: 'cancelada' };
    cancelarCitaServicio.mockResolvedValue({ validar: true, cita: citaCancelada });

    await expect(
      servicio.cancelar({ id: '10', rol: 'paciente' }, { citaId: '80', motivo })
    ).resolves.toEqual(citaCancelada);

    expect(cancelarCitaServicio).toHaveBeenCalledWith(db, {
      citaId: '80',
      ejecutorId: '10',
      motivo,
    }, AHORA);
  });

  test('un profesional puede cancelar como paciente si es titular', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });

    await expect(
      servicio.cancelar({ id: '10', rol: 'profesional' }, {
        citaId: '80',
        motivo: 'Solicitud de cancelación',
      })
    ).resolves.toMatchObject({ estado: 'cancelada' });
  });

  test('mapea la cancelación de una cita iniciada a 409', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });
    cancelarCitaServicio.mockResolvedValue({
      validar: false,
      mensaje: 'No se puede cancelar una cita que ya comenzó.',
      codigo: 'CITA_YA_OCURRIO',
    });

    await expect(
      servicio.cancelar({ id: '10', rol: 'paciente' }, {
        citaId: '80',
        motivo: 'Solicitud de cancelación',
      })
    ).rejects.toMatchObject({ status: 409, codigo: 'CITA_YA_OCURRIO' });
  });

  test('responde 404 al cancelar fuera del alcance sin llamar al servicio', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });

    await expect(
      servicio.cancelar({ id: '99', rol: 'paciente' }, {
        citaId: '80',
        motivo: 'Solicitud de cancelación',
      })
    ).rejects.toMatchObject({ status: 404, codigo: 'CITA_NO_ENCONTRADA' });
    expect(cancelarCitaServicio).not.toHaveBeenCalled();
  });

  test.each([
    ['23514', 400, 'DATOS_INVALIDOS'],
    ['57P01', 503, 'BASE_DATOS_NO_DISPONIBLE'],
  ])('traduce el error PostgreSQL %s al cancelar sin responder 500', async (codigo, status, codigoApi) => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });
    cancelarCitaServicio.mockRejectedValue(
      Object.assign(new Error('database error'), { code: codigo })
    );

    await expect(
      servicio.cancelar({ id: '10', rol: 'paciente' }, {
        citaId: '80',
        motivo: 'Solicitud de cancelación',
      })
    ).rejects.toMatchObject({ status, codigo: codigoApi });
  });

  test('propaga 23503 al manejador en cancelar, sin presentarlo como cita inexistente', async () => {
    const servicio = crearServicioCitas({ db, auditoria, enTransaccion, ahora: () => AHORA });
    const error = Object.assign(new Error('foreign key violation'), { code: '23503' });
    cancelarCitaServicio.mockRejectedValue(error);

    await expect(
      servicio.cancelar({ id: '10', rol: 'paciente' }, {
        citaId: '80',
        motivo: 'Solicitud de cancelación',
      })
    ).rejects.toBe(error);
  });
});
