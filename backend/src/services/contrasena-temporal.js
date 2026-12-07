const { randomBytes } = require('node:crypto');

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const NUMEROS = '23456789';
const CARACTERES = `${LETRAS}${NUMEROS}`;
const LONGITUD = 12;

function obtenerByte(generadorBytes) {
  const bytes = generadorBytes(1);
  if (!Buffer.isBuffer(bytes) || bytes.length !== 1) {
    throw new TypeError('El generador debe devolver un Buffer de un byte.');
  }
  return bytes[0];
}

function obtenerIndice(maximo, generadorBytes) {
  const limite = 256 - (256 % maximo);
  let byte;

  do {
    byte = obtenerByte(generadorBytes);
  } while (byte >= limite);

  return byte % maximo;
}

function elegirCaracter(alfabeto, generadorBytes) {
  return alfabeto[obtenerIndice(alfabeto.length, generadorBytes)];
}

function generarContrasenaTemporal(generadorBytes = randomBytes) {
  if (typeof generadorBytes !== 'function') {
    throw new TypeError('El generador de bytes debe ser una función.');
  }

  const caracteres = [
    elegirCaracter(LETRAS, generadorBytes),
    elegirCaracter(NUMEROS, generadorBytes),
  ];

  while (caracteres.length < LONGITUD) {
    caracteres.push(elegirCaracter(CARACTERES, generadorBytes));
  }

  for (let indice = caracteres.length - 1; indice > 0; indice -= 1) {
    const otroIndice = obtenerIndice(indice + 1, generadorBytes);
    [caracteres[indice], caracteres[otroIndice]] = [
      caracteres[otroIndice],
      caracteres[indice],
    ];
  }

  return caracteres.join('');
}

module.exports = { generarContrasenaTemporal };
