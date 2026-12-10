const citasRepository = require('../repositories/citas');

async function cancelarCita(db, { citaId, ejecutorId, motivo }) {
  if (
    citaId === null || citaId === undefined || citaId === ''
    || ejecutorId === null || ejecutorId === undefined || ejecutorId === ''
  ) {
    return {
      validar: false,
      mensaje: 'Completa el identificador de la cita y de quien ejecuta la acción.',
      codigo: 'DATOS_INVALIDOS',
    };
  }

  const motivoLimpio = typeof motivo === 'string' ? motivo.trim() : '';
  if (motivoLimpio === '' || motivoLimpio.length > 500) {
    return {
      validar: false,
      mensaje: 'Escribe un motivo de cancelación de hasta 500 caracteres.',
      codigo: 'MOTIVO_OBLIGATORIO',
    };
  }

  const cita = await citasRepository.buscarPorId(db, citaId);
  if (cita === null) {
    return {
      validar: false,
      mensaje: 'La cita indicada no existe.',
      codigo: 'CITA_NO_ENCONTRADA',
    };
  }

  if (cita.estado === 'cancelada') {
    return {
      validar: false,
      mensaje: 'La cita ya estaba cancelada.',
      codigo: 'CITA_YA_CANCELADA',
    };
  }

  const citaCancelada = await citasRepository.cancelar(db, {
    id: citaId,
    cancelada_por_id: ejecutorId,
    motivo_cancelacion: motivoLimpio,
  });
  if (citaCancelada === null) {
    return {
      validar: false,
      mensaje: 'La cita ya estaba cancelada.',
      codigo: 'CITA_YA_CANCELADA',
    };
  }

  return { validar: true, cita: citaCancelada };
}

module.exports = { cancelarCita };
