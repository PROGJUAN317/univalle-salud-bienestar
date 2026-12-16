const bcrypt = require('bcryptjs');
const auditoriaRepo = require('../repositories/auditoria');
const { crearRepositorioUsuarios } = require('../repositories/usuarios');
const { crear: crearProfesionalEnRepositorio } = require('../repositories/profesionales');
const { ejecutarEnTransaccion } = require('../repositories/transacciones');
const { errorCuentaExistente } = require('./errores-cuenta');
const { generarContrasenaTemporal } = require('./contrasena-temporal');

const COSTO_BCRYPT = 12;

function crearServicioProfesionales({
  db,
  usuariosRepositoryFactory = crearRepositorioUsuarios,
  profesionalesRepository = { crear: crearProfesionalEnRepositorio },
  auditoria = auditoriaRepo,
  ejecutarTransaccion = ejecutarEnTransaccion,
  bcryptjs = bcrypt,
  generarTemporal = generarContrasenaTemporal,
}) {
  async function crearProfesional(datos, actorId) {
    const contrasenaTemporal = generarTemporal();
    const contrasenaHash = await bcryptjs.hash(contrasenaTemporal, COSTO_BCRYPT);

    try {
      return await ejecutarTransaccion(db, async (cliente) => {
        const usuarios = usuariosRepositoryFactory(cliente);
        const usuario = await usuarios.crear({
          tipo_documento: datos.tipo_documento,
          numero_documento: datos.numero_documento,
          nombre_completo: datos.nombre_completo,
          fecha_nacimiento: datos.fecha_nacimiento,
          correo: datos.correo,
          contrasena_hash: contrasenaHash,
          rol: 'profesional',
          vinculo: 'trabajador',
          activo: true,
          debe_cambiar_contrasena: true,
        });

        const profesional = await profesionalesRepository.crear(cliente, {
          usuario_id: usuario.id,
          especialidad: datos.especialidad,
        });

        await auditoria.registrar(cliente, {
          actor_id: actorId,
          titular_id: usuario.id,
          accion: 'profesional.crear',
          entidad_id: profesional.id,
          origen: 'administrativa',
        });

        return {
          profesional: {
            id: profesional.id,
            usuario_id: profesional.usuario_id,
            nombre_completo: datos.nombre_completo,
            especialidad: profesional.especialidad,
          },
          contrasena_temporal: contrasenaTemporal,
        };
      });
    } catch (error) {
      if (error.code === '23505') throw errorCuentaExistente();
      throw error;
    }
  }

  return { crearProfesional };
}

module.exports = { crearServicioProfesionales };
