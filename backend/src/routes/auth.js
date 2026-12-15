const { Router } = require('express');
const jwt = require('jsonwebtoken');
const { ipKeyGenerator, rateLimit } = require('express-rate-limit');
const { AppError, crearRespuestaError } = require('../middlewares/errors');
const { autenticar } = require('../middlewares/autenticar');
const { cambioContrasenaSchema, loginSchema, registroSchema } = require('../schemas/auth');
const {
  CODIGOS_CAMBIO_CONTRASENA,
  crearServicioAuth,
  perfilPublico,
} = require('../services/auth');

const MENSAJE_REGISTRO_EXITOSO = 'Cuenta creada. Ahora puedes iniciar sesión.';
const MENSAJE_LIMITE_LOGIN = 'Demasiados intentos. Intenta de nuevo en unos minutos.';
const CODIGO_LIMITE_CAMBIO_CONTRASENA = 'LIMITE_DE_CAMBIO_CONTRASENA';
const MENSAJE_LIMITE_CAMBIO_CONTRASENA = 'Demasiados intentos. Intenta de nuevo más tarde.';
const VENTANA_LIMITE_REGISTRO_MS = 15 * 60 * 1000;
const LIMITE_REGISTRO_POR_IP = 10;
const VENTANA_LIMITE_CAMBIO_CONTRASENA_MS = 15 * 60 * 1000;

function normalizarParte(valor) {
  return typeof valor === 'string' ? valor.trim().toUpperCase() : '';
}

function claveIp(req) {
  return ipKeyGenerator(req.ip || req.socket.remoteAddress || '127.0.0.1');
}

function responderLimiteLogin(ventanaMs) {
  return (req, res) => {
    const resetTime = req.rateLimit && req.rateLimit.resetTime;
    const segundosHastaReintento =
      resetTime instanceof Date
        ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
        : Math.ceil(ventanaMs / 1000);

    res.set('Retry-After', String(segundosHastaReintento)).status(429).json(
      crearRespuestaError('LIMITE_DE_LOGIN', MENSAJE_LIMITE_LOGIN)
    );
  };
}

function responderLimiteRegistro(req, res) {
  const resetTime = req.rateLimit && req.rateLimit.resetTime;
  const segundosHastaReintento =
    resetTime instanceof Date
      ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
      : Math.ceil(VENTANA_LIMITE_REGISTRO_MS / 1000);

  res.set('Retry-After', String(segundosHastaReintento)).status(429).json(
    crearRespuestaError(
      'LIMITE_DE_REGISTROS',
      'Has alcanzado el límite de intentos de registro. Intenta de nuevo más tarde.'
    )
  );
}

function responderLimiteCambioContrasena(req, res) {
  const resetTime = req.rateLimit && req.rateLimit.resetTime;
  const segundosHastaReintento =
    resetTime instanceof Date
      ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
      : Math.ceil(VENTANA_LIMITE_CAMBIO_CONTRASENA_MS / 1000);

  res.set('Retry-After', String(segundosHastaReintento)).status(429).json(
    crearRespuestaError(
      CODIGO_LIMITE_CAMBIO_CONTRASENA,
      MENSAJE_LIMITE_CAMBIO_CONTRASENA
    )
  );
}

module.exports = function authRouter({ usuariosRepository, crearCuenta, config, rateLimits }) {
  const router = Router();
  const auth = crearServicioAuth({ usuarios: usuariosRepository, crearCuenta });
  const autenticarPeticion = autenticar({ usuariosRepository, config });
  const clavePorIdentidad = (req) =>
    `${claveIp(req)}:${normalizarParte(req.body && req.body.tipo_documento)}:${normalizarParte(
      req.body && req.body.numero_documento
    )}`;
  const limiteLoginPorIdentidad = rateLimit({
    windowMs: rateLimits.ventanaMs,
    limit: rateLimits.porIdentidad,
    keyGenerator: clavePorIdentidad,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: responderLimiteLogin(rateLimits.ventanaMs),
  });
  const limiteLoginPorIp = rateLimit({
    windowMs: rateLimits.ventanaMs,
    limit: rateLimits.porIp,
    keyGenerator: claveIp,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: responderLimiteLogin(rateLimits.ventanaMs),
  });
  const limiteRegistro = rateLimit({
    windowMs: VENTANA_LIMITE_REGISTRO_MS,
    limit: LIMITE_REGISTRO_POR_IP,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: responderLimiteRegistro,
  });
  const limiteCambioContrasena = rateLimit({
    windowMs: VENTANA_LIMITE_CAMBIO_CONTRASENA_MS,
    limit: 5,
    keyGenerator: (req) => `${req.usuario.id}:${claveIp(req)}`,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (req) => req.falloContrasenaActual !== true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: responderLimiteCambioContrasena,
  });

  router.post('/registro', limiteRegistro, async (req, res) => {
    const datos = registroSchema.parse(req.body);
    await auth.registrar(datos);
    res.status(201).json({ mensaje: MENSAJE_REGISTRO_EXITOSO });
  });

  router.post(
    '/login',
    limiteLoginPorIdentidad,
    limiteLoginPorIp,
    async (req, res) => {
      const datos = loginSchema.parse(req.body);
      const usuario = await auth.verificarCredenciales(datos);
      const token = jwt.sign(
        { sub: String(usuario.id) },
        config.jwtSecret,
        { algorithm: 'HS256', expiresIn: '8h' }
      );

      res.set('Cache-Control', 'no-store').status(200).json({ token });
    }
  );

  router.patch(
    '/contrasena',
    autenticarPeticion,
    limiteCambioContrasena,
    async (req, res) => {
      const datos = cambioContrasenaSchema.parse(req.body);
      try {
        await auth.cambiarContrasena({
          id: req.usuario.id,
          ...datos,
        });
      } catch (error) {
        if (
          error instanceof AppError &&
          error.codigo === CODIGOS_CAMBIO_CONTRASENA.ACTUAL_INCORRECTA
        ) {
          req.falloContrasenaActual = true;
        }
        throw error;
      }

      res.set('Cache-Control', 'no-store').status(200).json({
        mensaje: 'Contraseña actualizada.',
      });
    }
  );

  router.get('/yo', autenticarPeticion, async (req, res) => {
    res.set('Cache-Control', 'no-store').status(200).json({
      usuario: perfilPublico(res.locals.filaUsuario),
    });
  });

  return router;
};
