const { AppError } = require('../middlewares/errors');
const auditoriaRepo = require('../repositories/auditoria');
const eventosRepo = require('../repositories/eventos');
const inscripcionesRepo = require('../repositories/inscripciones');
const { ejecutarEnTransaccion } = require('../repositories/transacciones');
const { crearRepositorioUsuarios } = require('../repositories/usuarios');
const { cuposEvento } = require('./rules/cupos-evento');
const { inscripcionUnica } = require('./rules/inscripcion-unica');
const { origenDe, puedeSobre, resolverTitular } = require('./permisos');

const MENSAJE_DUPLICADA = 'Ya tienes una inscripción activa en este evento.';
const MENSAJE_YA_CANCELADA = 'Esta inscripción ya fue cancelada.';

// Los repositorios se reciben como dependencias para poder simularlos en las pruebas unitarias.
function crearServicioInscripciones({
  pool,
  eventos = eventosRepo,
  inscripciones = inscripcionesRepo,
  auditoria = auditoriaRepo,
  usuariosDe = crearRepositorioUsuarios,
  ahora = () => new Date(),
}) {
  // Recibe ya resueltos el titular, quién ejecuta y el origen: los permisos y resolverTitular
  // se aplican en la ruta, antes de llamar aquí.
  async function inscribirse({ eventoId, titularId, ejecutadaPorId, origen }) {
    try {
      return await ejecutarEnTransaccion(pool, async (client) => {
        // 1. El bloqueo hace esperar a una inscripción simultánea hasta que esta termine;
        //    así la segunda cuenta ya con este cupo ocupado (garantía de la regla 3).
        const evento = await eventos.bloquearPorId(client, eventoId);

        // 2 a 4. El evento existe, no está cancelado y no ha ocurrido (decisiones 1 y 2).
        // fecha_hora es timestamptz: la comparación es sobre el instante, igual en America/Bogota.
        // Un evento que empieza justo ahora ya ocurrió.
        if (!evento) throw new AppError('El evento no existe.', 404, 'EVENTO_NO_ENCONTRADO');
        if (evento.estado === 'cancelado') {
          throw new AppError('Este evento fue cancelado.', 409, 'EVENTO_NO_DISPONIBLE');
        }
        if (evento.fecha_hora <= ahora()) {
          throw new AppError('Este evento ya ocurrió.', 409, 'EVENTO_NO_DISPONIBLE');
        }

        // 5. El titular está activo.
        const titular = await usuariosDe(client).buscarUsuarioAutenticadoPorId(titularId);
        if (!titular || !titular.activo) {
          throw new AppError('La persona indicada no existe o no está activa.', 404, 'TITULAR_NO_ENCONTRADO');
        }

        // 6. Regla 4: no tiene ya una inscripción activa en este evento.
        const existente = await inscripciones.buscarActivaPorEventoYUsuario(client, {
          evento_id: eventoId,
          usuario_id: titularId,
        });
        const unica = inscripcionUnica(
          { evento_id: eventoId, usuario_id: titularId },
          existente ? [existente] : []
        );
        if (!unica.validar) throw new AppError(unica.mensaje, 409, 'INSCRIPCION_DUPLICADA');

        // 7. Regla 3: las inscripciones activas son menos que los cupos.
        const activas = await inscripciones.contarActivasPorEvento(client, eventoId);
        const cupos = cuposEvento(evento, activas);
        if (!cupos.validar) throw new AppError(cupos.mensaje, 409, 'CUPOS_AGOTADOS');

        // 8. Insertar y dejar el registro en la bitácora; ejecutarEnTransaccion confirma los dos.
        const inscripcion = await inscripciones.crear(client, {
          evento_id: eventoId,
          usuario_id: titularId,
          origen,
          inscrita_por_id: ejecutadaPorId,
        });
        await auditoria.registrar(client, {
          actor_id: ejecutadaPorId,
          titular_id: titularId,
          accion: 'inscripcion.crear',
          entidad_id: inscripcion.id,
          origen,
        });
        return inscripcion;
      });
    } catch (error) {
      // Segunda defensa de la regla 4: el índice único de la base responde con el mismo mensaje.
      if (error instanceof inscripcionesRepo.InscripcionDuplicada) {
        throw new AppError(MENSAJE_DUPLICADA, 409, 'INSCRIPCION_DUPLICADA');
      }
      throw error;
    }
  }

  // solicitante es quien tiene la sesión ({ id, rol }). Puede cancelar las suyas, y el
  // administrador cualquiera. Una ajena responde igual que una inexistente (404), para no
  // revelar que existe. No borra la fila: la marca como cancelada.
  async function cancelarInscripcion({ inscripcionId, solicitante }) {
    return ejecutarEnTransaccion(pool, async (client) => {
      const inscripcion = await inscripciones.buscarPorId(client, inscripcionId);
      if (!inscripcion || !puedeSobre(solicitante, 'inscripciones:cancelar', { usuario_id: inscripcion.usuario_id })) {
        throw new AppError('La inscripción no existe.', 404, 'INSCRIPCION_NO_ENCONTRADA');
      }
      if (inscripcion.estado === 'cancelada') {
        throw new AppError(MENSAJE_YA_CANCELADA, 409, 'INSCRIPCION_YA_CANCELADA');
      }

      // Cancelar libera un cupo, así que bloquea el evento igual que inscribirse (decisión 0015).
      const evento = await eventos.bloquearPorId(client, inscripcion.evento_id);
      // Decisión 2: con el evento cancelado, la inscripción se conserva tal cual.
      if (evento.estado === 'cancelado') {
        throw new AppError('Este evento fue cancelado.', 409, 'EVENTO_NO_DISPONIBLE');
      }

      // El repositorio solo cancela si sigue activa: null significa que otra petición
      // la canceló mientras esta esperaba el bloqueo.
      const cancelada = await inscripciones.cancelar(client, {
        id: inscripcionId,
        cancelada_por_id: solicitante.id,
      });
      if (!cancelada) throw new AppError(MENSAJE_YA_CANCELADA, 409, 'INSCRIPCION_YA_CANCELADA');
      await auditoria.registrar(client, {
        actor_id: solicitante.id,
        titular_id: inscripcion.usuario_id,
        accion: 'inscripcion.cancelar',
        entidad_id: inscripcion.id,
        origen: origenDe(solicitante.id, inscripcion.usuario_id),
      });
      return cancelada;
    });
  }

  // El administrador ve todas y puede filtrar por persona, evento y estado. Los demás ven solo
  // las suyas: resolverTitular devuelve su propio id, o 403 si piden las de otra persona.
  async function listarInscripciones({ solicitante, filtros = {} }) {
    const usuarioId = solicitante.rol === 'administrador'
      ? filtros.usuario_id
      : resolverTitular(solicitante, filtros.usuario_id).titularId;

    const filas = await inscripciones.listar(pool, {
      usuario_id: usuarioId,
      evento_id: filtros.evento_id,
      estado: filtros.estado,
    });
    return filas.map((fila) => ({
      id: fila.id,
      estado: fila.estado,
      origen: fila.origen,
      usuario_id: fila.usuario_id,
      inscrita_por_id: fila.inscrita_por_id,
      cancelada_por_id: fila.cancelada_por_id,
      cancelada_en: fila.cancelada_en,
      creada_en: fila.creada_en,
      evento: {
        id: fila.evento_id,
        nombre: fila.evento_nombre,
        fecha_hora: fila.evento_fecha_hora,
        estado: fila.evento_estado,
      },
    }));
  }

  return { inscribirse, cancelarInscripcion, listarInscripciones };
}

module.exports = { crearServicioInscripciones };
