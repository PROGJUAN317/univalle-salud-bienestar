const { ZodError } = require('zod');
const { rutaSinConsulta } = require('./ruta-sin-consulta');

// Error esperado de negocio: lleva un mensaje comprensible para la persona usuaria.
class AppError extends Error {
  constructor(message, status = 400, codigo = 'ERROR_DE_SOLICITUD', detalles) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

function crearRespuestaError(codigo, mensaje, detalles) {
  const error = { codigo, mensaje };
  if (detalles !== undefined) error.detalles = detalles;
  return { error };
}

function notFound(_req, res) {
  res.status(404).json(crearRespuestaError('RUTA_NO_ENCONTRADA', 'La ruta solicitada no existe.'));
}

function errorHandler({ logger }) {
  return function handleError(err, req, res, _next) {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json(
        crearRespuestaError('JSON_INVALIDO', 'El cuerpo de la petición no es un JSON válido.')
      );
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json(
        crearRespuestaError('CUERPO_DEMASIADO_GRANDE', 'El cuerpo de la petición es demasiado grande.')
      );
    }
    if (err instanceof ZodError) {
      const detalles = err.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message }));
      return res.status(400).json(
        crearRespuestaError('DATOS_INVALIDOS', 'Hay datos por corregir.', detalles)
      );
    }
    if (err instanceof AppError) {
      return res.status(err.status).json(
        crearRespuestaError(err.codigo, err.message, err.detalles)
      );
    }
    // Error inesperado: se registra sin cuerpo de la petición para no exponer datos personales.
    logger.error({ err: { message: err.message, stack: err.stack }, url: rutaSinConsulta(req) }, 'Error no controlado');
    return res.status(500).json(
      crearRespuestaError('ERROR_INTERNO', 'Ocurrió un error inesperado. Intenta de nuevo.')
    );
  };
}

module.exports = { AppError, crearRespuestaError, notFound, errorHandler };
