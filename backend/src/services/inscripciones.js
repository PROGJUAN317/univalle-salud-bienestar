const { AppError } = require('../middlewares/errors');
const eventosRepo = require('../repositories/eventos');
const inscripcionesRepo = require('../repositories/inscripciones');
const { crearRepositorioUsuarios } = require('../repositories/usuarios');
const { puede, puedeSobre, resolverTitular } = require('./permisos');
const { cuposEvento } = require('./rules/cupos-evento');
const { inscripcionUnica } = require('./rules/inscripcion-unica');

// Los ids son BIGINT: un texto que no sea entero positivo haría fallar la consulta con un 500.
function esIdValido(id) {
  return (typeof id === 'number' && Number.isInteger(id) && id > 0) ||
    (typeof id === 'string' && /^[1-9]\d*$/.test(id));
}

const sinPermiso = () =>
  new AppError('No tienes permiso para realizar esta acción.', 403, 'SIN_PERMISO');
const eventoNoEncontrado = () =>
  new AppError('El evento no existe.', 404, 'EVENTO_NO_ENCONTRADO');
const inscripcionNoEncontrada = () =>
  new AppError('La inscripción no existe.', 404, 'INSCRIPCION_NO_ENCONTRADA');
const inscripcionYaCancelada = () =>
  new AppError('Esta inscripción ya estaba cancelada.', 409, 'INSCRIPCION_YA_CANCELADA');

function inscripcionDuplicada(origen) {
  const mensaje = origen === 'administrativa'
    ? 'Esta persona ya tiene una inscripción activa en este evento.'
    : 'Ya tienes una inscripción activa en este evento.';
  return new AppError(mensaje, 409, 'INSCRIPCION_DUPLICADA');
}

function crearServicioInscripciones({ pool, ahora = () => new Date() }) {
  async function enTransaccion(trabajo) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const resultado = await trabajo(client);
      await client.query('COMMIT');
      return resultado;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Bloquea el evento antes de contar: una segunda inscripción simultánea espera a que
  // termine la primera y cuenta ya con su cupo ocupado (regla 3).
  async function inscribirse(usuario, { eventoId, titularId } = {}) {
    const { titularId: titular, origen } = resolverTitular(usuario, titularId);
    if (!puede(usuario.rol, 'eventos:inscribirse')) throw sinPermiso();
    if (!esIdValido(eventoId)) throw eventoNoEncontrado();

    try {
      return await enTransaccion(async (client) => {
        if (origen === 'administrativa') {
          const persona = await crearRepositorioUsuarios(client).buscarUsuarioAutenticadoPorId(titular);
          if (!persona || !persona.activo) {
            throw new AppError('La persona indicada no existe o no está activa.', 404, 'TITULAR_NO_ENCONTRADO');
          }
        }

        const evento = await eventosRepo.bloquearPorId(client, eventoId);
        if (!evento) throw eventoNoEncontrado();
        if (evento.estado !== 'activo') {
          throw new AppError('Este evento fue cancelado.', 409, 'EVENTO_NO_DISPONIBLE');
        }
        if (evento.fecha_hora <= ahora()) {
          throw new AppError('Este evento ya ocurrió.', 409, 'EVENTO_NO_DISPONIBLE');
        }

        // Se revisa antes que los cupos: a quien ya está inscrito le sirve más este mensaje.
        const existente = await inscripcionesRepo.buscarActivaPorEventoYUsuario(client, {
          evento_id: eventoId,
          usuario_id: titular,
        });
        const unica = inscripcionUnica(
          { evento_id: eventoId, usuario_id: titular },
          existente ? [existente] : []
        );
        if (!unica.validar) throw inscripcionDuplicada(origen);

        const activas = await inscripcionesRepo.contarActivasPorEvento(client, eventoId);
        const cupos = cuposEvento(evento, activas);
        if (!cupos.validar) throw new AppError(cupos.mensaje, 409, 'CUPOS_AGOTADOS');

        return inscripcionesRepo.crear(client, {
          evento_id: eventoId,
          usuario_id: titular,
          origen,
          inscrita_por_id: usuario.id,
        });
      });
    } catch (error) {
      // Respaldo del índice único, por si la comprobación anterior no alcanzó a verla.
      if (error instanceof inscripcionesRepo.InscripcionDuplicada) throw inscripcionDuplicada(origen);
      throw error;
    }
  }

  // Una inscripción ajena responde 404, igual que una inexistente, para no revelar que existe.
  async function cancelar(usuario, inscripcionId) {
    if (!usuario || !puede(usuario.rol, 'inscripciones:cancelar')) throw sinPermiso();
    if (!esIdValido(inscripcionId)) throw inscripcionNoEncontrada();

    const inscripcion = await inscripcionesRepo.buscarPorId(pool, inscripcionId);
    if (!inscripcion || !puedeSobre(usuario, 'inscripciones:cancelar', inscripcion)) {
      throw inscripcionNoEncontrada();
    }
    if (inscripcion.estado !== 'activa') throw inscripcionYaCancelada();

    // El repositorio devuelve null si otra petición la canceló entre la lectura y este paso.
    const cancelada = await inscripcionesRepo.cancelar(pool, {
      id: inscripcionId,
      cancelada_por_id: usuario.id,
    });
    if (!cancelada) throw inscripcionYaCancelada();
    return cancelada;
  }

  return { inscribirse, cancelar };
}

module.exports = { crearServicioInscripciones };
