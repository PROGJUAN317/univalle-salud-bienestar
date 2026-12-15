const citasRepository = require('../repositories/citas');
const { ConflictoDeHorario } = require('../errors/conflicto-de-horario');
const { calcularFin, validarFranja } = require('./rules/franja-horaria');
const { validarFuturo } = require('./rules/fecha-futura');
const { noCrucesCitas } = require('./rules/no-cruces-citas');
const { validarHorasCitas } = require('./rules/horas-validas');

async function reprogramarCita(db, {
  citaId,
  ejecutorId,
  ejecutorEsProfesional,
  nuevoInicio,
  motivo,
}, ahora = new Date()) {
  if (
    citaId === null || citaId === undefined || citaId === ''
    || ejecutorId === null || ejecutorId === undefined || ejecutorId === ''
    || typeof ejecutorEsProfesional !== 'boolean'
  ) {
    return {
      validar: false,
      mensaje: 'Completa la cita, quien ejecuta la acción y la nueva fecha y hora.',
      codigo: 'DATOS_INVALIDOS',
    };
  }

  if (nuevoInicio === null || nuevoInicio === undefined || nuevoInicio === '') {
    return {
      validar: false,
      mensaje: 'Completa la cita, quien ejecuta la acción y la nueva fecha y hora.',
      codigo: 'DATOS_INVALIDOS',
    };
  }

  const fin = calcularFin(nuevoInicio);
  // Defensa explícita por si cambia el cálculo; hoy calcularFin debe producir un fin posterior.
  const resultadoHoras = validarHorasCitas(nuevoInicio, fin);
  if (!resultadoHoras.validar) {
    return {
      validar: false,
      mensaje: resultadoHoras.mensaje,
      codigo: 'HORAS_INVALIDAS',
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

  if (cita.estado !== 'activa') {
    return {
      validar: false,
      mensaje: 'No se puede reprogramar una cita cancelada.',
      codigo: 'CITA_CANCELADA',
    };
  }

  if (new Date(cita.inicio).getTime() <= new Date(ahora).getTime()) {
    return {
      validar: false,
      mensaje: 'No se puede reprogramar una cita que ya comenzó.',
      codigo: 'CITA_YA_OCURRIO',
    };
  }

  const resultadoFranja = validarFranja(nuevoInicio);
  if (!resultadoFranja.validar) {
    return {
      validar: false,
      mensaje: resultadoFranja.mensaje,
      codigo: 'FRANJA_INVALIDA',
    };
  }

  const resultadoFuturo = validarFuturo(nuevoInicio, ahora);
  if (!resultadoFuturo.validar) {
    return {
      validar: false,
      mensaje: resultadoFuturo.mensaje,
      codigo: 'FECHA_EN_EL_PASADO',
    };
  }

  const motivoNormalizado = typeof motivo === 'string' ? motivo.trim() : '';
  if (
    ejecutorEsProfesional
    && (motivoNormalizado === '' || motivoNormalizado.length > 500)
  ) {
    return {
      validar: false,
      mensaje: 'Escribe un motivo de reprogramación de hasta 500 caracteres.',
      codigo: 'MOTIVO_OBLIGATORIO',
    };
  }
  const motivoReprogramacion = motivoNormalizado || null;

  const citasExistentes = await citasRepository.listarActivasDelProfesional(
    db,
    cita.profesional_id,
    nuevoInicio,
    fin
  );
  const citasParaRegla = citasExistentes.map((citaExistente) => ({
    ...citaExistente,
    inicio: new Date(citaExistente.inicio).toISOString(),
    fin: new Date(citaExistente.fin).toISOString(),
  }));
  const resultadoCruces = noCrucesCitas(
    {
      profesional_id: cita.profesional_id,
      inicio: new Date(nuevoInicio).toISOString(),
      fin: fin.toISOString(),
      estado: 'activa',
    },
    citasParaRegla,
    { excluirCitaId: cita.id }
  );
  if (!resultadoCruces.validar) {
    return {
      validar: false,
      mensaje: resultadoCruces.mensaje,
      codigo: 'CONFLICTO_HORARIO',
    };
  }

  try {
    const citaReprogramada = await citasRepository.reprogramar(db, {
      id: citaId,
      inicio: nuevoInicio,
      fin,
    });
    if (citaReprogramada === null) {
      return {
        validar: false,
        mensaje: 'No se puede reprogramar una cita cancelada.',
        codigo: 'CITA_CANCELADA',
      };
    }

    // El motivo no se guarda en citas; se devuelve para que una capa posterior lo use en auditoría.
    return {
      validar: true,
      cita: citaReprogramada,
      motivoReprogramacion,
    };
  } catch (error) {
    if (error instanceof ConflictoDeHorario) {
      return {
        validar: false,
        mensaje: error.message,
        codigo: 'CONFLICTO_HORARIO',
      };
    }
    throw error;
  }
}

module.exports = { reprogramarCita };
