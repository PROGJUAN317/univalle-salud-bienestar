const { AppError } = require('../middlewares/errors');
const citasRepository = require('../repositories/citas');
const { puedeSobre } = require('./permisos');
const { agendarCita } = require('./agendar-cita');

const ERRORES_AGENDAMIENTO = Object.freeze({
  DATOS_INVALIDOS: 400,
  FRANJA_INVALIDA: 400,
  PROFESIONAL_NO_ENCONTRADO: 404,
  PROFESIONAL_INACTIVO: 404,
  TITULAR_ES_PROFESIONAL: 409,
  CONFLICTO_HORARIO: 409,
});

function crearServicioCitas({ db }) {
  async function agendar(datos) {
    const resultado = await agendarCita(db, datos);
    if (resultado.validar) return resultado.cita;

    const status = ERRORES_AGENDAMIENTO[resultado.codigo];
    if (status === undefined) {
      throw new Error(`Código de error de agendarCita no reconocido: ${resultado.codigo}`);
    }

    throw new AppError(resultado.mensaje, status, resultado.codigo);
  }

  async function listar(usuario, filtros, { incluirCitasComoPaciente = true } = {}) {
    const alcance = {};
    if (usuario.rol === 'paciente') alcance.pacienteId = usuario.id;
    if (usuario.rol === 'profesional') {
      alcance.profesionalUsuarioId = usuario.id;
      alcance.incluirCitasComoPaciente = incluirCitasComoPaciente;
    }

    const citas = await citasRepository.listar(db, { ...alcance, ...filtros });
    return citas;
  }

  async function obtenerPorId(usuario, citaId) {
    const cita = await citasRepository.buscarParaConsultaPorId(db, citaId);
    if (!cita || !puedeSobre(usuario, 'citas:consultar', cita)) {
      throw new AppError('La cita indicada no existe.', 404, 'CITA_NO_ENCONTRADA');
    }

    const citaPublica = { ...cita };
    delete citaPublica.profesional_usuario_id;
    return citaPublica;
  }

  async function listarCronograma(usuario) {
    if (usuario.rol !== 'profesional') {
      throw new AppError(
        'Solo los profesionales pueden consultar su cronograma.',
        403,
        'SIN_PERMISO'
      );
    }

    return listar(usuario, {}, { incluirCitasComoPaciente: false });
  }

  return { agendar, listar, obtenerPorId, listarCronograma };
}

module.exports = { crearServicioCitas };
