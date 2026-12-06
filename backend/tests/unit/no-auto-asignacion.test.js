const { validarNoAutoAsignacion } = require('../../src/services/rules/no-auto-asignacion');

describe('validarNoAutoAsignacion', () => {
  test('rechaza la autoasignación aunque los ids tengan tipos distintos', () => {
    expect(validarNoAutoAsignacion(42, '42')).toEqual({
      validar: false,
      mensaje: 'No puedes agendar una cita contigo mismo como profesional.',
    });
  });

  test('permite agendar cuando el titular y el profesional son distintos', () => {
    expect(validarNoAutoAsignacion('42', 43)).toEqual({
      validar: true,
      mensaje: '',
    });
  });
});
