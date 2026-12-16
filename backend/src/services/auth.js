const bcrypt = require('bcryptjs');
const { AppError } = require('../middlewares/errors');
const auditoriaRepo = require('../repositories/auditoria');
const { ejecutarEnTransaccion } = require('../repositories/transacciones');
const { crearRepositorioUsuarios } = require('../repositories/usuarios');
const { registroSchema } = require('../schemas/auth');
const { CODIGO_CUENTA_EXISTENTE, errorCuentaExistente } = require('./errores-cuenta');

const MENSAJE_PRIMER_ADMIN_YA_EXISTE =
  'Ya existe una cuenta con rol administrador; no se creó otra.';
const MENSAJE_IDENTIDAD_PRIMER_ADMIN_EXISTENTE =
  'El documento o el correo ya pertenece a una cuenta. No se promovió a administrador.';
const MENSAJE_CREDENCIALES_INVALIDAS = 'Documento o contraseña incorrectos.';
const CODIGO_CREDENCIALES_INVALIDAS = 'CREDENCIALES_INVALIDAS';
const CODIGOS_CAMBIO_CONTRASENA = Object.freeze({
  ACTUAL_INCORRECTA: 'CONTRASENA_ACTUAL_INCORRECTA',
  NUEVA_IGUAL: 'CONTRASENA_NUEVA_IGUAL',
});
const MENSAJE_CONTRASENA_ACTUAL_INCORRECTA = 'La contraseña actual no es correcta.';
const MENSAJE_CONTRASENA_NUEVA_IGUAL = 'La nueva contraseña debe ser distinta de la actual.';
const CODIGO_SESION_NO_VALIDA = 'SESION_NO_VALIDA';
const MENSAJE_SESION_NO_VALIDA = 'Sesión no válida. Inicia sesión de nuevo.';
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

function errorCredencialesInvalidas() {
  return new AppError(
    MENSAJE_CREDENCIALES_INVALIDAS,
    401,
    CODIGO_CREDENCIALES_INVALIDAS
  );
}

// Crea la cuenta y su registro en la bitácora con el mismo cliente (una transacción abierta).
// Quien se registra, o el primer administrador, es a la vez actor y titular: aún no hay otra sesión.
async function crearCuentaRegistrada(cliente, usuario, origen) {
  const creado = await crearRepositorioUsuarios(cliente).crear(usuario);
  await auditoriaRepo.registrar(cliente, {
    actor_id: creado.id,
    titular_id: creado.id,
    accion: 'usuario.crear',
    entidad_id: creado.id,
    origen,
  });
  return creado;
}

// Forma de crear cuentas del registro público: cuenta y bitácora se guardan juntas.
function crearCuentaConBitacora(db) {
  return (usuario) =>
    ejecutarEnTransaccion(db, (cliente) => crearCuentaRegistrada(cliente, usuario, 'autogestion'));
}

async function crearPrimerAdmin(cliente, datos) {
  const datosValidados = registroSchema.parse({
    ...datos,
    vinculo: 'trabajador',
  });
  const usuarios = crearRepositorioUsuarios(cliente);

  await usuarios.bloquearCreacionPrimerAdmin();
  if (await usuarios.existeAdministrador()) {
    throw new AppError(MENSAJE_PRIMER_ADMIN_YA_EXISTE, 409, 'PRIMER_ADMIN_YA_EXISTE');
  }

  const identificadores = {
    tipo_documento: datosValidados.tipo_documento,
    numero_documento: datosValidados.numero_documento,
    correo: datosValidados.correo,
  };
  if (await usuarios.existePorDocumentoOCorreo(identificadores)) {
    throw new AppError(
      MENSAJE_IDENTIDAD_PRIMER_ADMIN_EXISTENTE,
      409,
      CODIGO_CUENTA_EXISTENTE
    );
  }

  const contrasenaHash = await bcrypt.hash(datosValidados.contrasena, COSTO_BCRYPT);
  try {
    await crearCuentaRegistrada(cliente, {
      tipo_documento: datosValidados.tipo_documento,
      numero_documento: datosValidados.numero_documento,
      nombre_completo: datosValidados.nombre_completo,
      fecha_nacimiento: datosValidados.fecha_nacimiento,
      correo: datosValidados.correo,
      contrasena_hash: contrasenaHash,
      rol: 'administrador',
      vinculo: 'trabajador',
      activo: true,
      debe_cambiar_contrasena: true,
    }, 'administrativa');
  } catch (error) {
    if (error.code === '23505') {
      throw new AppError(
        MENSAJE_IDENTIDAD_PRIMER_ADMIN_EXISTENTE,
        409,
        CODIGO_CUENTA_EXISTENTE
      );
    }
    throw error;
  }
}

function crearServicioAuth({
  usuarios,
  bcryptjs = bcrypt,
  crearCuenta = (usuario) => usuarios.crear(usuario),
}) {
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
      await crearCuenta(usuario);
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

  async function cambiarContrasena({ id, contrasena_actual, contrasena_nueva }) {
    const usuario = await usuarios.buscarHashContrasenaPorId(id);
    if (!usuario) {
      throw new AppError(MENSAJE_SESION_NO_VALIDA, 401, CODIGO_SESION_NO_VALIDA);
    }

    const contrasenaActualValida = await bcryptjs.compare(
      contrasena_actual,
      usuario.contrasena_hash
    );
    if (!contrasenaActualValida) {
      throw new AppError(
        MENSAJE_CONTRASENA_ACTUAL_INCORRECTA,
        400,
        CODIGOS_CAMBIO_CONTRASENA.ACTUAL_INCORRECTA
      );
    }

    if (contrasena_nueva === contrasena_actual) {
      throw new AppError(
        MENSAJE_CONTRASENA_NUEVA_IGUAL,
        400,
        CODIGOS_CAMBIO_CONTRASENA.NUEVA_IGUAL
      );
    }

    const contrasenaHash = await bcryptjs.hash(contrasena_nueva, COSTO_BCRYPT);
    const actualizado = await usuarios.actualizarContrasena({
      id,
      contrasena_hash: contrasenaHash,
    });
    if (!actualizado) {
      throw new AppError(MENSAJE_SESION_NO_VALIDA, 401, CODIGO_SESION_NO_VALIDA);
    }
  }

  return { cambiarContrasena, registrar, verificarCredenciales };
}

module.exports = {
  CODIGOS_CAMBIO_CONTRASENA,
  crearCuentaConBitacora,
  crearPrimerAdmin,
  crearServicioAuth,
  perfilPublico,
};
