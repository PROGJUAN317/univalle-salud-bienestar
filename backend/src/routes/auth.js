const { Router } = require('express');
const jwt = require('jsonwebtoken');
const { ipKeyGenerator, rateLimit } = require('express-rate-limit');
const { crearRespuestaError } = require('../middlewares/errors');
const { autenticar } = require('../middlewares/autenticar');
const { loginSchema, registroSchema } = require('../schemas/auth');
const { crearServicioAuth, perfilPublico } = require('../services/auth');

const MENSAJE_REGISTRO_EXITOSO = 'Cuenta creada. Ahora puedes iniciar sesión.';
const MENSAJE_LIMITE_LOGIN = 'Demasiados intentos. Intenta de nuevo en unos minutos.';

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

module.exports = function authRouter({ usuariosRepository, config, rateLimits }) {
  const router = Router();
  const auth = crearServicioAuth({ usuarios: usuariosRepository });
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
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json(
        crearRespuestaError(
          'LIMITE_DE_REGISTROS',
          'Has alcanzado el límite de intentos de registro. Intenta de nuevo más tarde.'
        )
      );
    },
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

  router.get('/yo', autenticar({ usuariosRepository, config }), async (req, res) => {
    res.set('Cache-Control', 'no-store').status(200).json({
      usuario: perfilPublico(res.locals.filaUsuario),
    });
  });

  return router;
};
