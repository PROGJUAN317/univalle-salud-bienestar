const jwt = require('jsonwebtoken');
const { crearRespuestaError } = require('./errors');

const MENSAJE_SESION_NO_VALIDA = 'Sesión no válida. Inicia sesión de nuevo.';

function responderSesionNoValida(res) {
  return res.status(401).json(
    crearRespuestaError('SESION_NO_VALIDA', MENSAJE_SESION_NO_VALIDA)
  );
}

function autenticar({ usuariosRepository, config }) {
  return async function autenticarPeticion(req, res, next) {
    const autorizacion = req.get('authorization') || '';
    const coincidencia = /^Bearer ([^\s]+)$/i.exec(autorizacion);
    if (!coincidencia) return responderSesionNoValida(res);

    let payload;
    try {
      payload = jwt.verify(coincidencia[1], config.jwtSecret, {
        algorithms: ['HS256'],
      });
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        return res.status(401).json(
          crearRespuestaError('SESION_EXPIRADA', MENSAJE_SESION_NO_VALIDA)
        );
      }
      if (error instanceof jwt.JsonWebTokenError) return responderSesionNoValida(res);
      throw error;
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.sub !== 'string' ||
      !/^\d+$/.test(payload.sub)
    ) {
      return responderSesionNoValida(res);
    }

    const usuario = await usuariosRepository.buscarUsuarioAutenticadoPorId(payload.sub);
    if (!usuario || !usuario.activo) return responderSesionNoValida(res);

    res.locals.filaUsuario = usuario;
    req.usuario = {
      id: usuario.id,
      rol: usuario.rol,
      activo: usuario.activo,
      debe_cambiar_contrasena: usuario.debe_cambiar_contrasena,
    };
    return next();
  };
}

module.exports = { autenticar, responderSesionNoValida };
