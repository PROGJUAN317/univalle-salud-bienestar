const { validarFuturo } = require('../../src/services/rules/fecha-futura');

describe('validarFuturo', () => {
  const ahora = new Date('2026-12-07T10:00:00-05:00');

  test.each([
    ['un minuto antes', new Date(ahora.getTime() - 60 * 1000), false],
    ['el mismo instante', ahora, false],
    ['una hora después', new Date(ahora.getTime() + 60 * 60 * 1000), true],
  ])('valida una fecha %s', (_caso, inicio, esperado) => {
    expect(validarFuturo(inicio, ahora)).toEqual(
      esperado
        ? { validar: true }
        : {
          validar: false,
          mensaje: 'La fecha y hora de inicio debe ser posterior al momento actual.',
        }
    );
  });
});
