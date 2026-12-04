const loggerPorDefecto = require('../config/logger');
const { responderSesionNoValida } = require('./autenticar');
const { crearRespuestaError } = require('./errors');
const { PERMISOS, puede } = require('../services/permisos');

const MENSAJE_SIN_PERMISO = 'No tienes permiso para realizar esta acción.';

function responderSinPermiso(res) {
  return res.status(403).json(
    crearRespuestaError('SIN_PERMISO', MENSAJE_SIN_PERMISO)
  );
}

function autorizar(accion, logger = loggerPorDefecto) {
  return function autorizarPeticion(req, res, next) {
    if (!req.usuario) return responderSesionNoValida(res);

    if (!Object.hasOwn(PERMISOS, accion)) {
      logger.error({ accion }, 'Acción de autorización no definida en la matriz de permisos.');
      return responderSinPermiso(res);
    }

    if (!puede(req.usuario.rol, accion)) return responderSinPermiso(res);

    return next();
  };
}

module.exports = { autorizar };
