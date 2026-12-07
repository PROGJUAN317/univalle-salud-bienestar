const citasRepository = require('../repositories/citas');
const profesionalesRepository = require('../repositories/profesionales');
const { ConflictoDeHorario } = require('../errors/conflicto-de-horario');
const { calcularFin, validarFranja } = require('./rules/franja-horaria');
const { noCrucesCitas } = require('./rules/no-cruces-citas');

async function agendarCita(db, {
  titularId,
  ejecutorId,
  origen,
  profesionalId,
  inicio,
  motivo,
}) {
  if (
    titularId === null || titularId === undefined || titularId === ''
    || ejecutorId === null || ejecutorId === undefined || ejecutorId === ''
    || profesionalId === null || profesionalId === undefined || profesionalId === ''
    || inicio === null || inicio === undefined || inicio === ''
  ) {
    return {
      validar: false,
      mensaje: 'Completa el paciente, quien ejecuta la acción, el profesional y el inicio de la cita.',
      codigo: 'DATOS_INVALIDOS',
    };
  }

  if (origen !== 'autogestion' && origen !== 'administrativa') {
    return {
      validar: false,
      mensaje: 'Selecciona un origen válido: autogestion o administrativa.',
      codigo: 'DATOS_INVALIDOS',
    };
  }

  if (origen === 'autogestion' && String(ejecutorId) !== String(titularId)) {
    return {
      validar: false,
      mensaje: 'En autogestión, el paciente debe ser quien agenda la cita.',
      codigo: 'DATOS_INVALIDOS',
    };
  }

  const resultadoFranja = validarFranja(inicio);
  if (!resultadoFranja.validar) {
    return {
      validar: false,
      mensaje: resultadoFranja.mensaje,
      codigo: 'FRANJA_INVALIDA',
    };
  }

  const fin = calcularFin(inicio);
  const profesional = await profesionalesRepository.buscarPorId(db, profesionalId);
  if (profesional === null) {
    return {
      validar: false,
      mensaje: 'El profesional indicado no existe.',
      codigo: 'PROFESIONAL_NO_ENCONTRADO',
    };
  }

  if (profesional.activo === false) {
    return {
      validar: false,
      mensaje: 'El profesional no está disponible para agendar citas.',
      codigo: 'PROFESIONAL_INACTIVO',
    };
  }

  if (String(titularId) === String(profesional.usuario_id)) {
    return {
      validar: false,
      mensaje: 'No puedes agendar una cita contigo mismo como profesional.',
      codigo: 'TITULAR_ES_PROFESIONAL',
    };
  }

  const citasExistentes = await citasRepository.listarActivasDelProfesional(
    db,
    profesionalId,
    inicio,
    fin
  );
  const citasParaRegla = citasExistentes.map((cita) => ({
    ...cita,
    inicio: new Date(cita.inicio).toISOString(),
    fin: new Date(cita.fin).toISOString(),
  }));
  const resultadoCruces = noCrucesCitas(
    {
      profesional_id: profesionalId,
      inicio: new Date(inicio).toISOString(),
      fin: fin.toISOString(),
      estado: 'activa',
    },
    citasParaRegla
  );
  if (!resultadoCruces.validar) {
    return {
      validar: false,
      mensaje: resultadoCruces.mensaje,
      codigo: 'CONFLICTO_HORARIO',
    };
  }

  // El prechequeo da un mensaje claro y puede probarse sin base; la exclusión de PostgreSQL garantiza el resultado concurrente.
  try {
    const cita = await citasRepository.crear(db, {
      paciente_id: titularId,
      profesional_id: profesionalId,
      inicio,
      fin,
      motivo,
      origen,
      creada_por_id: ejecutorId,
    });
    return { validar: true, cita };
  } catch (error) {
    if (error instanceof ConflictoDeHorario) {
      // Si db pertenece a una transacción abierta fuera del servicio, quien la abrió debe hacer ROLLBACK.
      return {
        validar: false,
        mensaje: error.message,
        codigo: 'CONFLICTO_HORARIO',
      };
    }
    throw error;
  }
}

module.exports = { agendarCita };
