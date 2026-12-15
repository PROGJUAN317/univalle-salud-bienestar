const { AppError } = require('../middlewares/errors');
const auditoriaRepo = require('../repositories/auditoria');
const profesionalesRepo = require('../repositories/profesionales');
const { ejecutarEnTransaccion } = require('../repositories/transacciones');
const { crearRepositorioUsuarios } = require('../repositories/usuarios');
const { mismoId } = require('./permisos');
const { conservarAdministradorActivo, esAdministradorActivo } = require('./rules/ultimo-administrador');

const MENSAJE_SIN_ESPECIALIDAD =
  'Esta persona no tiene una especialidad registrada, así que no puede pasar a profesional.';

// Los repositorios se reciben como dependencias para poder simularlos en las pruebas.
function crearServicioUsuarios({
  db,
  usuariosDe = crearRepositorioUsuarios,
  profesionales = profesionalesRepo,
  auditoria = auditoriaRepo,
  ejecutarTransaccion = ejecutarEnTransaccion,
}) {
  async function buscarPorDocumento(numeroDocumento) {
    return usuariosDe(db).buscarPorNumeroDocumento(numeroDocumento);
  }

  async function modificar(usuarioId, cambios, { actorId, accion }) {
    return ejecutarTransaccion(db, async (cliente) => {
      const usuarios = usuariosDe(cliente);

      // 1. Bloquea a la persona y a todos los administradores activos. Otro cambio simultáneo
      //    espera aquí y, al continuar, ya ve cuántos administradores quedaron.
      const bloqueados = await usuarios.bloquearConAdministradoresActivos(usuarioId);
      const actual = bloqueados.find(({ id }) => mismoId(id, usuarioId));
      if (!actual) throw new AppError('El usuario no existe.', 404, 'USUARIO_NO_ENCONTRADO');

      // 2. La regla decide con datos que nadie más puede cambiar hasta el COMMIT.
      const nuevo = { rol: actual.rol, activo: actual.activo, ...cambios };
      const regla = conservarAdministradorActivo(
        actual,
        nuevo,
        bloqueados.filter(esAdministradorActivo).length
      );
      if (!regla.validar) throw new AppError(regla.mensaje, 409, 'ULTIMO_ADMINISTRADOR');

      // 3. El perfil profesional sigue a la cuenta: quien deja el rol o queda inactivo deja de
      //    aparecer para agendar. Se desactiva, no se borra, para conservar sus citas.
      const perfil = await profesionales.actualizarActivoPorUsuario(cliente, {
        usuario_id: usuarioId,
        activo: nuevo.rol === 'profesional' && nuevo.activo,
      });
      if (cambios.rol === 'profesional' && !perfil) {
        throw new AppError(MENSAJE_SIN_ESPECIALIDAD, 409, 'PROFESIONAL_SIN_ESPECIALIDAD');
      }

      const modificado = await usuarios.actualizarRolYEstado({ id: usuarioId, rol: nuevo.rol, activo: nuevo.activo });

      // 4. La bitácora va en la misma transacción. Si el valor ya era ese, no hubo cambio que registrar.
      if (nuevo.rol !== actual.rol || nuevo.activo !== actual.activo) {
        await auditoria.registrar(cliente, {
          actor_id: actorId,
          titular_id: usuarioId,
          accion,
          entidad_id: usuarioId,
          origen: 'administrativa',
        });
      }
      return modificado;
    });
  }

  return {
    buscarPorDocumento,
    cambiarRol: (usuarioId, rol, actorId) =>
      modificar(usuarioId, { rol }, { actorId, accion: 'usuario.cambiar_rol' }),
    cambiarEstado: (usuarioId, activo, actorId) =>
      modificar(usuarioId, { activo }, { actorId, accion: 'usuario.cambiar_estado' }),
  };
}

module.exports = { crearServicioUsuarios };
