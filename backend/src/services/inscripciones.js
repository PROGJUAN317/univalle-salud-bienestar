const { AppError } = require('../middlewares/errors');
const eventosRepo = require('../repositories/eventos');
const inscripcionesRepo = require('../repositories/inscripciones');
const { ejecutarEnTransaccion } = require('../repositories/transacciones');
const { crearRepositorioUsuarios } = require('../repositories/usuarios');
const { cuposEvento } = require('./rules/cupos-evento');
const { inscripcionUnica } = require('./rules/inscripcion-unica');

const MENSAJE_DUPLICADA = 'Ya tienes una inscripción activa en este evento.';

// Los repositorios se reciben como dependencias para poder simularlos en las pruebas unitarias.
function crearServicioInscripciones({
  pool,
  eventos = eventosRepo,
  inscripciones = inscripcionesRepo,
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

        // 8. Insertar; ejecutarEnTransaccion confirma.
        return inscripciones.crear(client, {
          evento_id: eventoId,
          usuario_id: titularId,
          origen,
          inscrita_por_id: ejecutadaPorId,
        });
      });
    } catch (error) {
      // Segunda defensa de la regla 4: el índice único de la base responde con el mismo mensaje.
      if (error instanceof inscripcionesRepo.InscripcionDuplicada) {
        throw new AppError(MENSAJE_DUPLICADA, 409, 'INSCRIPCION_DUPLICADA');
      }
      throw error;
    }
  }

  return { inscribirse };
}

module.exports = { crearServicioInscripciones };
