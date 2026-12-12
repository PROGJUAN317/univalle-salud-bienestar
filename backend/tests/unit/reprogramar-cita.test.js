jest.mock('../../src/repositories/citas', () => ({
  buscarPorId: jest.fn(),
  listarActivasDelProfesional: jest.fn(),
  reprogramar: jest.fn(),
}));
jest.mock('../../src/services/rules/franja-horaria', () => {
  const regla = jest.requireActual('../../src/services/rules/franja-horaria');
  return {
    ...regla,
    calcularFin: jest.fn(regla.calcularFin),
  };
});

const citasRepository = require('../../src/repositories/citas');
const { calcularFin } = require('../../src/services/rules/franja-horaria');
const { ConflictoDeHorario } = require('../../src/errors/conflicto-de-horario');
const { reprogramarCita } = require('../../src/services/reprogramar-cita');

const db = {};
const AHORA = new Date('2026-12-01T10:00:00-05:00');
const calcularFinOriginal = jest.requireActual('../../src/services/rules/franja-horaria').calcularFin;
const citaActiva = {
  id: '80',
  profesional_id: '30',
  inicio: '2026-12-07T10:00:00-05:00',
  fin: '2026-12-07T11:00:00-05:00',
  estado: 'activa',
};
const citaReprogramada = {
  ...citaActiva,
  inicio: '2026-12-07T12:00:00-05:00',
  fin: '2026-12-07T13:00:00-05:00',
};

function datosSolicitud(cambios = {}) {
  return {
    citaId: '80',
    ejecutorId: '10',
    ejecutorEsProfesional: false,
    nuevoInicio: '2026-12-07T12:00:00-05:00',
    ...cambios,
  };
}

function reprogramar(datos, ahora = AHORA) {
  return reprogramarCita(db, datos, ahora);
}

async function esperarRechazo(datos, mensaje, codigo) {
  await expect(reprogramar(datos)).resolves.toEqual({
    validar: false,
    mensaje,
    codigo,
  });
  expect(citasRepository.reprogramar).not.toHaveBeenCalled();
}

beforeEach(() => {
  jest.clearAllMocks();
  calcularFin.mockImplementation(calcularFinOriginal);
  citasRepository.buscarPorId.mockResolvedValue(citaActiva);
  citasRepository.listarActivasDelProfesional.mockResolvedValue([]);
  citasRepository.reprogramar.mockResolvedValue(citaReprogramada);
});

describe('reprogramarCita', () => {
  test('rechaza un fin calculado inválido antes de consultar los repositorios', async () => {
    const datos = datosSolicitud();
    calcularFin.mockReturnValue(new Date(datos.nuevoInicio));

    await expect(reprogramar(datos)).resolves.toEqual({
      validar: false,
      mensaje: 'La hora de fin debe ser posterior a la hora de inicio.',
      codigo: 'HORAS_INVALIDAS',
    });

    expect(citasRepository.buscarPorId).not.toHaveBeenCalled();
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
    expect(citasRepository.reprogramar).not.toHaveBeenCalled();
  });

  test('el paciente reprograma sin motivo', async () => {
    await expect(reprogramar(datosSolicitud())).resolves.toEqual({
      validar: true,
      cita: citaReprogramada,
      motivoReprogramacion: null,
    });
    expect(citasRepository.reprogramar).toHaveBeenCalledWith(db, {
      id: '80',
      inicio: '2026-12-07T12:00:00-05:00',
      fin: new Date('2026-12-07T13:00:00-05:00'),
    });
  });

  test('el profesional reprograma con el motivo limpio en el resultado', async () => {
    await expect(reprogramar(datosSolicitud({
      ejecutorEsProfesional: true,
      motivo: '  Cambio de disponibilidad  ',
    }))).resolves.toEqual({
      validar: true,
      cita: citaReprogramada,
      motivoReprogramacion: 'Cambio de disponibilidad',
    });
  });

  test('acepta un motivo profesional de 500 caracteres', async () => {
    const motivo = 'a'.repeat(500);

    await expect(reprogramar(datosSolicitud({
      ejecutorEsProfesional: true,
      motivo,
    }))).resolves.toMatchObject({
      validar: true,
      motivoReprogramacion: motivo,
    });
  });

  test.each([
    ['sin motivo', undefined],
    ['un motivo en blanco', '   '],
    ['un motivo demasiado largo', 'a'.repeat(501)],
  ])('el profesional no puede reprogramar con %s', async (descripcion, motivo) => {
    await esperarRechazo(
      datosSolicitud({ ejecutorEsProfesional: true, motivo }),
      'Escribe un motivo de reprogramación de hasta 500 caracteres.',
      'MOTIVO_OBLIGATORIO'
    );
    expect(citasRepository.buscarPorId).toHaveBeenCalledTimes(1);
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza si el indicador de ejecutor profesional no es booleano', async () => {
    await esperarRechazo(
      datosSolicitud({ ejecutorEsProfesional: 'false' }),
      'Completa la cita, quien ejecuta la acción y la nueva fecha y hora.',
      'DATOS_INVALIDOS'
    );
    expect(citasRepository.buscarPorId).not.toHaveBeenCalled();
  });

  test('rechaza una franja inválida después de comprobar el estado de la cita', async () => {
    await esperarRechazo(
      datosSolicitud({ nuevoInicio: '2026-12-06T10:00:00-05:00' }),
      'Las citas solo se pueden programar de lunes a sábado.',
      'FRANJA_INVALIDA'
    );
    expect(citasRepository.buscarPorId).toHaveBeenCalledTimes(1);
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza una cita inexistente', async () => {
    citasRepository.buscarPorId.mockResolvedValue(null);

    await esperarRechazo(
      datosSolicitud(),
      'La cita indicada no existe.',
      'CITA_NO_ENCONTRADA'
    );
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza una cita cancelada', async () => {
    citasRepository.buscarPorId.mockResolvedValue({
      ...citaActiva,
      estado: 'cancelada',
    });

    await esperarRechazo(
      datosSolicitud(),
      'No se puede reprogramar una cita cancelada.',
      'CITA_CANCELADA'
    );
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza una cita que ya comenzó antes de validar su nueva fecha', async () => {
    citasRepository.buscarPorId.mockResolvedValue({
      ...citaActiva,
      inicio: '2020-01-06T10:00:00-05:00',
    });

    await esperarRechazo(
      datosSolicitud({ nuevoInicio: '2020-01-06T10:00:00-05:00' }),
      'No se puede reprogramar una cita que ya comenzó.',
      'CITA_YA_OCURRIO'
    );
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza una nueva fecha pasada con FECHA_EN_EL_PASADO', async () => {
    await esperarRechazo(
      datosSolicitud({ nuevoInicio: '2020-01-06T10:00:00-05:00' }),
      'La fecha y hora de inicio debe ser posterior al momento actual.',
      'FECHA_EN_EL_PASADO'
    );
    expect(citasRepository.buscarPorId).toHaveBeenCalledTimes(1);
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza el horario ocupado por otra cita', async () => {
    citasRepository.listarActivasDelProfesional.mockResolvedValue([{
      id: '81',
      profesional_id: '30',
      inicio: '2026-12-07T12:00:00-05:00',
      fin: '2026-12-07T13:00:00-05:00',
      estado: 'activa',
    }]);

    await esperarRechazo(
      datosSolicitud(),
      'El profesional ya tiene una cita en ese horario. Elige otro horario.',
      'CONFLICTO_HORARIO'
    );
  });

  test('no bloquea por la propia cita en la lista de cruces', async () => {
    citasRepository.listarActivasDelProfesional.mockResolvedValue([{
      ...citaActiva,
      inicio: '2026-12-07T12:00:00-05:00',
      fin: '2026-12-07T13:00:00-05:00',
    }]);

    await expect(reprogramar(datosSolicitud())).resolves.toMatchObject({
      validar: true,
      motivoReprogramacion: null,
    });
    expect(citasRepository.reprogramar).toHaveBeenCalledTimes(1);
  });

  test('acepta una hora contigua a otra cita', async () => {
    citasRepository.listarActivasDelProfesional.mockResolvedValue([{
      id: '81',
      profesional_id: '30',
      inicio: '2026-12-07T11:00:00-05:00',
      fin: '2026-12-07T12:00:00-05:00',
      estado: 'activa',
    }]);

    await expect(reprogramar(datosSolicitud({
      nuevoInicio: '2026-12-07T12:00:00-05:00',
    }))).resolves.toMatchObject({ validar: true });
    expect(citasRepository.reprogramar).toHaveBeenCalledTimes(1);
  });

  test('acepta conservar el mismo horario sin chocar consigo misma', async () => {
    citasRepository.listarActivasDelProfesional.mockResolvedValue([citaActiva]);

    await expect(reprogramar(datosSolicitud({
      nuevoInicio: citaActiva.inicio,
    }))).resolves.toMatchObject({ validar: true });
    expect(citasRepository.reprogramar).toHaveBeenCalledTimes(1);
  });

  test('traduce una carrera en el mismo conflicto de horario', async () => {
    citasRepository.reprogramar.mockRejectedValue(
      new ConflictoDeHorario(Object.assign(new Error('exclusion violation'), { code: '23P01' }))
    );

    await expect(reprogramar(datosSolicitud())).resolves.toEqual({
      validar: false,
      mensaje: 'El profesional ya tiene una cita en ese horario. Elige otro horario.',
      codigo: 'CONFLICTO_HORARIO',
    });
  });

  test('propaga errores de reprogramar distintos de ConflictoDeHorario', async () => {
    const error = Object.assign(new Error('database unavailable'), { code: 'ECONNREFUSED' });
    citasRepository.reprogramar.mockRejectedValue(error);

    await expect(reprogramar(datosSolicitud())).rejects.toBe(error);
  });
});
