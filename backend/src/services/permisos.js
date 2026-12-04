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
  'citas:cronograma': Object.freeze(['profesional', 'administrador']),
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

module.exports = { PERMISOS, puede };
