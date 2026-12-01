const pino = require('pino');

// Los campos sensibles se ocultan: nunca deben aparecer en los registros.
const camposSensibles = [
  'contrasena',
  'contrasena_hash',
  'authorization',
  'token',
  'motivo',
  'fecha_nacimiento',
  'numero_documento',
  'correo',
  'telefono',
];

const rutasSensibles = camposSensibles.flatMap((campo) => [
  campo,
  `*.${campo}`,
  `req.body.${campo}`,
]);

const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  redact: {
    paths: [...rutasSensibles, 'req.headers.authorization', '*.password'],
    censor: '[REDACTADO]',
  },
});

module.exports = logger;
