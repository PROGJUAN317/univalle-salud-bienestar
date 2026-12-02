const bcrypt = require('bcryptjs');
const { AppError } = require('../middlewares/errors');

const MENSAJE_CUENTA_EXISTENTE =
  'Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión.';
const CODIGO_CUENTA_EXISTENTE = 'CUENTA_EXISTENTE';
const MENSAJE_CREDENCIALES_INVALIDAS = 'Documento o contraseña incorrectos.';
const CODIGO_CREDENCIALES_INVALIDAS = 'CREDENCIALES_INVALIDAS';
const COSTO_BCRYPT = 12;
const HASH_FALSO = bcrypt.hashSync('credencial-falsa-no-utilizable', COSTO_BCRYPT);

function perfilPublico(fila) {
  return {
    id: fila.id,
    nombre_completo: fila.nombre_completo,
    correo: fila.correo,
    tipo_documento: fila.tipo_documento,
    numero_documento: fila.numero_documento,
    rol: fila.rol,
    vinculo: fila.vinculo,
    debe_cambiar_contrasena: fila.debe_cambiar_contrasena,
  };
}

function errorCuentaExistente() {
  return new AppError(MENSAJE_CUENTA_EXISTENTE, 409, CODIGO_CUENTA_EXISTENTE);
}

function errorCredencialesInvalidas() {
  return new AppError(
    MENSAJE_CREDENCIALES_INVALIDAS,
    401,
    CODIGO_CREDENCIALES_INVALIDAS
  );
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

  async function verificarCredenciales({ tipo_documento, numero_documento, contrasena }) {
    const usuario = await usuarios.buscarPorDocumento({ tipo_documento, numero_documento });
    const hash = usuario ? usuario.contrasena_hash : HASH_FALSO;
    const contrasenaValida = await bcryptjs.compare(contrasena, hash);

    if (!usuario || !usuario.activo || !contrasenaValida) {
      throw errorCredencialesInvalidas();
    }

    return { id: usuario.id };
  }

  return { registrar, verificarCredenciales };
}

module.exports = { crearServicioAuth, perfilPublico };
