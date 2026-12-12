const { conservarAdministradorActivo } = require('../../src/services/rules/ultimo-administrador');

const admin = { rol: 'administrador', activo: true };
const paciente = { rol: 'paciente', activo: true };

describe('regla: siempre queda un administrador activo', () => {
  test.each([
    ['degradar', { rol: 'paciente', activo: true }],
    ['desactivar', { rol: 'administrador', activo: false }],
  ])('válido: permite %s a un administrador si queda otro', (_caso, nuevo) => {
    expect(conservarAdministradorActivo(admin, nuevo, 2)).toEqual({ validar: true, mensaje: '' });
  });

  test.each([
    ['degradar', { rol: 'profesional', activo: true }],
    ['desactivar', { rol: 'administrador', activo: false }],
  ])('rechazo: impide %s al último administrador activo', (_caso, nuevo) => {
    const resultado = conservarAdministradorActivo(admin, nuevo, 1);
    expect(resultado.validar).toBe(false);
    expect(resultado.mensaje).toContain('sin administradores activos');
  });

  test.each([
    ['dejar igual al último administrador', admin, admin],
    ['desactivar a un paciente', paciente, { ...paciente, activo: false }],
    ['degradar a un administrador ya inactivo', { ...admin, activo: false }, { rol: 'paciente', activo: false }],
    ['ascender a un paciente', paciente, admin],
  ])('límite: con un solo administrador permite %s', (_caso, actual, nuevo) => {
    expect(conservarAdministradorActivo(actual, nuevo, 1).validar).toBe(true);
  });
});
