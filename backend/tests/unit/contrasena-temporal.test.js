const { generarContrasenaTemporal } = require('../../src/services/contrasena-temporal');

const CARACTERES_PERMITIDOS =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

function bytesConstantes(valor) {
  return () => Buffer.from([valor]);
}

describe('generarContrasenaTemporal', () => {
  test('genera 12 caracteres permitidos con al menos una letra y un número', () => {
    const contrasena = generarContrasenaTemporal(bytesConstantes(0));

    expect(contrasena).toHaveLength(12);
    expect([...contrasena].every((caracter) => CARACTERES_PERMITIDOS.includes(caracter))).toBe(true);
    expect(/[A-Za-z]/.test(contrasena)).toBe(true);
    expect(/[2-9]/.test(contrasena)).toBe(true);
    expect(/[0O1lI]/.test(contrasena)).toBe(false);
  });

  test('genera una nueva contraseña para cada conjunto de bytes', () => {
    let valor = 0;
    const generadorBytes = () => {
      const byte = valor;
      valor += 1;
      return Buffer.from([byte]);
    };
    const primera = generarContrasenaTemporal(generadorBytes);
    const segunda = generarContrasenaTemporal(generadorBytes);

    expect(segunda).not.toBe(primera);
  });
});
