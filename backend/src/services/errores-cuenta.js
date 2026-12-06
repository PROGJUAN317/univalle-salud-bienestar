const { AppError } = require('../middlewares/errors');

const CODIGO_CUENTA_EXISTENTE = 'CUENTA_EXISTENTE';
const MENSAJE_CUENTA_EXISTENTE =
  'Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión.';

function errorCuentaExistente() {
  return new AppError(MENSAJE_CUENTA_EXISTENTE, 409, CODIGO_CUENTA_EXISTENTE);
}

module.exports = { CODIGO_CUENTA_EXISTENTE, errorCuentaExistente };
