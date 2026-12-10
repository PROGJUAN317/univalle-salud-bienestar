jest.mock('../../src/repositories/citas', () => ({
  buscarPorId: jest.fn(),
  cancelar: jest.fn(),
}));

const citasRepository = require('../../src/repositories/citas');
const { cancelarCita } = require('../../src/services/cancelar-cita');

const db = {};
const citaActiva = { id: '80', estado: 'activa' };
const citaCancelada = { id: '80', estado: 'cancelada' };

function datosSolicitud(cambios = {}) {
  return {
    citaId: '80',
    ejecutorId: '20',
    motivo: 'Solicitud de cancelación',
    ...cambios,
  };
}

async function esperarRechazo(datos, mensaje, codigo, cancelarEsperado = false) {
  await expect(cancelarCita(db, datos)).resolves.toEqual({
    validar: false,
    mensaje,
    codigo,
  });
  if (cancelarEsperado) {
    expect(citasRepository.cancelar).toHaveBeenCalledTimes(1);
  } else {
    expect(citasRepository.cancelar).not.toHaveBeenCalled();
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  citasRepository.buscarPorId.mockResolvedValue(citaActiva);
  citasRepository.cancelar.mockResolvedValue(citaCancelada);
});

describe('cancelarCita', () => {
  test('cancela con el motivo limpio y el ejecutor como cancelada_por_id', async () => {
    const datos = datosSolicitud({ motivo: '  Solicitud de cancelación  ' });

    await expect(cancelarCita(db, datos)).resolves.toEqual({
      validar: true,
      cita: citaCancelada,
    });
    expect(citasRepository.buscarPorId).toHaveBeenCalledWith(db, datos.citaId);
    expect(citasRepository.cancelar).toHaveBeenCalledWith(db, {
      id: datos.citaId,
      cancelada_por_id: datos.ejecutorId,
      motivo_cancelacion: 'Solicitud de cancelación',
    });
  });

  test('rechaza si falta el identificador de la cita o del ejecutor', async () => {
    await esperarRechazo(
      datosSolicitud({ citaId: '' }),
      'Completa el identificador de la cita y de quien ejecuta la acción.',
      'DATOS_INVALIDOS'
    );
    expect(citasRepository.buscarPorId).not.toHaveBeenCalled();
  });

  test.each([
    ['motivo ausente', undefined],
    ['motivo en blanco', '   '],
    ['motivo demasiado largo', 'a'.repeat(501)],
  ])('rechaza %s antes de consultar citas', async (caso, motivo) => {
    await esperarRechazo(
      datosSolicitud({ motivo }),
      'Escribe un motivo de cancelación de hasta 500 caracteres.',
      'MOTIVO_OBLIGATORIO'
    );
    expect(citasRepository.buscarPorId).not.toHaveBeenCalled();
  });

  test('rechaza una cita inexistente', async () => {
    citasRepository.buscarPorId.mockResolvedValue(null);

    await esperarRechazo(
      datosSolicitud(),
      'La cita indicada no existe.',
      'CITA_NO_ENCONTRADA'
    );
    expect(citasRepository.buscarPorId).toHaveBeenCalledTimes(1);
  });

  test('rechaza una cita que ya estaba cancelada', async () => {
    citasRepository.buscarPorId.mockResolvedValue(citaCancelada);

    await esperarRechazo(
      datosSolicitud(),
      'La cita ya estaba cancelada.',
      'CITA_YA_CANCELADA'
    );
    expect(citasRepository.cancelar).not.toHaveBeenCalled();
  });

  test('rechaza si la cita se cancela durante la operación', async () => {
    citasRepository.cancelar.mockResolvedValue(null);

    await esperarRechazo(
      datosSolicitud(),
      'La cita ya estaba cancelada.',
      'CITA_YA_CANCELADA',
      true
    );
  });
});
