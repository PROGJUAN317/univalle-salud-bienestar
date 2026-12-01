const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { crearRespuestaError } = require('../middlewares/errors');
const { crearRepositorioUsuarios } = require('../repositories/usuarios');
const { registroSchema } = require('../schemas/auth');
const { crearServicioAuth } = require('../services/auth');

const MENSAJE_REGISTRO_EXITOSO = 'Cuenta creada. Ahora puedes iniciar sesión.';

module.exports = function authRouter({ db }) {
  const router = Router();
  const usuarios = crearRepositorioUsuarios(db);
  const auth = crearServicioAuth({ usuarios });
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

  return router;
};
