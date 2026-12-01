const bcrypt = require('bcryptjs');
const { AppError } = require('../middlewares/errors');

const MENSAJE_CUENTA_EXISTENTE =
  'Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión.';
const CODIGO_CUENTA_EXISTENTE = 'CUENTA_EXISTENTE';
const COSTO_BCRYPT = 12;

function errorCuentaExistente() {
  return new AppError(MENSAJE_CUENTA_EXISTENTE, 409, CODIGO_CUENTA_EXISTENTE);
}

function crearServicioAuth({ usuarios, bcryptjs = bcrypt }) {
  async function registrar(datos) {
    const identificadores = {
      tipo_documento: datos.tipo_documento,
      numero_documento: datos.numero_documento,
      correo: datos.correo,
    };

    if (await usuarios.existePorDocumentoOCorreo(identificadores)) {
      throw errorCuentaExistente();
    }

    const contrasenaHash = await bcryptjs.hash(datos.contrasena, COSTO_BCRYPT);
    const usuario = {
      tipo_documento: datos.tipo_documento,
      numero_documento: datos.numero_documento,
      nombre_completo: datos.nombre_completo,
      fecha_nacimiento: datos.fecha_nacimiento,
      correo: datos.correo,
      contrasena_hash: contrasenaHash,
      rol: 'paciente',
      vinculo: datos.vinculo,
      activo: true,
      debe_cambiar_contrasena: false,
    };

    try {
      await usuarios.crear(usuario);
    } catch (error) {
      if (error.code === '23505') throw errorCuentaExistente();
      throw error;
    }
  }

  return { registrar };
}

module.exports = { crearServicioAuth };
