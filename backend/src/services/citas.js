const { AppError } = require('../middlewares/errors');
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

  return { agendar };
}

module.exports = { crearServicioCitas };
