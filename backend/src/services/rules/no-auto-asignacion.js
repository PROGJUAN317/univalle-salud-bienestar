const { mismoId } = require('../permisos');

const MENSAJE_AUTO_ASIGNACION =
  'No puedes agendar una cita contigo mismo como profesional.';

function validarNoAutoAsignacion(titularId, profesionalUsuarioId) {
  const esAutoAsignacion = mismoId(titularId, profesionalUsuarioId);

  return {
    validar: !esAutoAsignacion,
    mensaje: esAutoAsignacion ? MENSAJE_AUTO_ASIGNACION : '',
  };
}

module.exports = { validarNoAutoAsignacion };
