const { autenticar, responderSesionNoValida } = require('./autenticar');
const { autorizar } = require('./autorizar');
const { crearRespuestaError } = require('./errors');

const CODIGO_CAMBIO_CONTRASENA_REQUERIDO = 'CAMBIO_CONTRASENA_REQUERIDO';
const MENSAJE_CAMBIO_CONTRASENA_REQUERIDO =
  'Debes cambiar tu contraseña antes de continuar.';

function exigirContrasenaActualizada(req, res, next) {
  if (!req.usuario) return responderSesionNoValida(res);

  if (req.usuario.debe_cambiar_contrasena === true) {
    return res.status(403).json(
      crearRespuestaError(
        CODIGO_CAMBIO_CONTRASENA_REQUERIDO,
        MENSAJE_CAMBIO_CONTRASENA_REQUERIDO
      )
    );
  }

  return next();
}

function crearProtegida({ usuariosRepository, config, logger }) {
  const autenticarPeticion = autenticar({ usuariosRepository, config });

  return function protegida(accion) {
    return [
      autenticarPeticion,
      exigirContrasenaActualizada,
      autorizar(accion, logger),
    ];
  };
}

module.exports = { crearProtegida, exigirContrasenaActualizada };
