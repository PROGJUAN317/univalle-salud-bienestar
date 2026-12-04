const { PERMISOS, puede } = require('../../src/services/permisos');

const roles = ['paciente', 'profesional', 'administrador'];
const permisosEsperados = {
  'citas:consultar': roles,
  'citas:agendar': roles,
  'citas:reprogramar': roles,
  'citas:cancelar': roles,
  'eventos:consultar': roles,
  'eventos:inscribirse': roles,
  'inscripciones:consultar': roles,
  'inscripciones:cancelar': roles,
  'perfil:propio': roles,
  'profesionales:consultar': roles,
  'citas:cronograma': ['profesional', 'administrador'],
  'eventos:gestionar': ['administrador'],
  'profesionales:gestionar': ['administrador'],
  'usuarios:buscar': ['administrador'],
  'usuarios:gestionar': ['administrador'],
  'auditoria:consultar': ['administrador'],
  'metricas:consultar': ['administrador'],
};

const casosMatriz = Object.entries(permisosEsperados).flatMap(([accion, permitidos]) =>
  roles.map((rol) => [rol, accion, permitidos.includes(rol)])
);

describe('puede', () => {
  test.each(casosMatriz)('%s tiene permiso esperado para %s', (rol, accion, esperado) => {
    expect(puede(rol, accion)).toBe(esperado);
  });

  test.each(['desconocido', '', null, undefined])(
    'deniega el rol desconocido %s',
    (rol) => {
      expect(puede(rol, 'citas:consultar')).toBe(false);
    }
  );

  test.each(['desconocida', '', null, undefined])(
    'deniega la acción desconocida %s',
    (accion) => {
      expect(puede('administrador', accion)).toBe(false);
    }
  );

  test.each(['__proto__', 'constructor'])(
    'deniega la clave heredada %s como rol o acción',
    (clave) => {
      expect(puede(clave, 'citas:consultar')).toBe(false);
      expect(puede('paciente', clave)).toBe(false);
    }
  );

  test('la matriz coincide exactamente con las acciones aprobadas', () => {
    expect(Object.keys(PERMISOS).sort()).toEqual(Object.keys(permisosEsperados).sort());
  });
});
