const { AppError } = require('../middlewares/errors');

const PERMISOS = Object.freeze({
  'citas:consultar': Object.freeze(['paciente', 'profesional', 'administrador']),
  'citas:agendar': Object.freeze(['paciente', 'profesional', 'administrador']),
  'citas:reprogramar': Object.freeze(['paciente', 'profesional', 'administrador']),
  'citas:cancelar': Object.freeze(['paciente', 'profesional', 'administrador']),
  'eventos:consultar': Object.freeze(['paciente', 'profesional', 'administrador']),
  'eventos:inscribirse': Object.freeze(['paciente', 'profesional', 'administrador']),
  'inscripciones:consultar': Object.freeze(['paciente', 'profesional', 'administrador']),
  'inscripciones:cancelar': Object.freeze(['paciente', 'profesional', 'administrador']),
  'perfil:propio': Object.freeze(['paciente', 'profesional', 'administrador']),
  'profesionales:consultar': Object.freeze(['paciente', 'profesional', 'administrador']),
  'citas:cronograma': Object.freeze(['profesional']),
  'eventos:gestionar': Object.freeze(['administrador']),
  'profesionales:gestionar': Object.freeze(['administrador']),
  'usuarios:buscar': Object.freeze(['administrador']),
  'usuarios:gestionar': Object.freeze(['administrador']),
  'auditoria:consultar': Object.freeze(['administrador']),
  'metricas:consultar': Object.freeze(['administrador']),
});

function puede(rol, accion) {
  return Object.hasOwn(PERMISOS, accion) && PERMISOS[accion].includes(rol);
}

function mismoId(a, b) {
  if (a === null || a === undefined || b === null || b === undefined) {
    return false;
  }
  return String(a) === String(b);
}

function puedeSobre(usuario, accion, recurso) {
  if (
    !usuario ||
    !puede(usuario.rol, accion) ||
    !recurso ||
    typeof recurso !== 'object' ||
    Array.isArray(recurso)
  ) {
    return false;
  }

  if (usuario.rol === 'administrador') return true;

  switch (accion) {
    case 'citas:consultar':
    case 'citas:reprogramar':
    case 'citas:cancelar':
      return (
        mismoId(usuario.id, recurso.paciente_id) ||
        mismoId(usuario.id, recurso.profesional_usuario_id)
      );
    case 'citas:cronograma':
      return mismoId(usuario.id, recurso.profesional_usuario_id);
    case 'inscripciones:consultar':
    case 'inscripciones:cancelar':
      return mismoId(usuario.id, recurso.usuario_id);
    default:
      return false;
  }
}

function esIdValido(id) {
  if (typeof id === 'number') return Number.isInteger(id) && id > 0;
  return typeof id === 'string' && /^[1-9]\d*$/.test(id);
}

// Origen que se guarda en la bitácora: si actúa el propio titular es autogestión; si actúa otra
// persona (el administrador o el profesional asignado), es administrativa.
function origenDe(ejecutorId, titularId) {
  return mismoId(ejecutorId, titularId) ? 'autogestion' : 'administrativa';
}

function resolverTitular(usuario, titularSolicitadoId) {
  if (!usuario || !esIdValido(usuario.id)) {
    throw new AppError('Sesión no válida. Inicia sesión de nuevo.', 401, 'SESION_NO_VALIDA');
  }

  if (titularSolicitadoId === undefined) {
    return { titularId: usuario.id, origen: 'autogestion' };
  }

  if (!esIdValido(titularSolicitadoId)) {
    throw new AppError('El titular indicado no es válido.', 400, 'TITULAR_INVALIDO');
  }

  if (mismoId(usuario.id, titularSolicitadoId)) {
    return { titularId: usuario.id, origen: 'autogestion' };
  }

  if (usuario.rol !== 'administrador') {
    throw new AppError(
      'No puedes actuar en nombre de otra persona.',
      403,
      'TITULAR_NO_PERMITIDO'
    );
  }

  return { titularId: titularSolicitadoId, origen: 'administrativa' };
}

module.exports = { PERMISOS, puede, mismoId, puedeSobre, origenDe, resolverTitular };
