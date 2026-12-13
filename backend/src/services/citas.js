const { AppError } = require('../middlewares/errors');
const auditoriaRepo = require('../repositories/auditoria');
const citasRepository = require('../repositories/citas');
const { ejecutarEnTransaccion } = require('../repositories/transacciones');
const { ConflictoDeHorario } = require('../errors/conflicto-de-horario');
const { puedeSobre, mismoId, origenDe } = require('./permisos');
const { agendarCita } = require('./agendar-cita');
const { reprogramarCita } = require('./reprogramar-cita');
const { cancelarCita } = require('./cancelar-cita');

const ERRORES_AGENDAMIENTO = Object.freeze({
  DATOS_INVALIDOS: 400,
  FRANJA_INVALIDA: 400,
  FECHA_EN_EL_PASADO: 400,
  PROFESIONAL_NO_ENCONTRADO: 404,
  PROFESIONAL_INACTIVO: 404,
  TITULAR_ES_PROFESIONAL: 409,
  CONFLICTO_HORARIO: 409,
});

const ERRORES_REPROGRAMACION = Object.freeze({
  DATOS_INVALIDOS: 400,
  FRANJA_INVALIDA: 400,
  FECHA_EN_EL_PASADO: 400,
  MOTIVO_OBLIGATORIO: 400,
  CITA_NO_ENCONTRADA: 404,
  CITA_CANCELADA: 409,
  CITA_YA_OCURRIO: 409,
  CONFLICTO_HORARIO: 409,
});

const ERRORES_CANCELACION = Object.freeze({
  DATOS_INVALIDOS: 400,
  MOTIVO_OBLIGATORIO: 400,
  CITA_NO_ENCONTRADA: 404,
  CITA_YA_CANCELADA: 409,
  CITA_YA_OCURRIO: 409,
});

const CODIGOS_CONEXION_BASE_DATOS = new Set([
  '57P01',
  '57P02',
  '57P03',
  '53300',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

function esErrorBaseDatos(error) {
  if (!error || typeof error !== 'object' || typeof error.code !== 'string') return false;
  return /^08[0-9A-Z]{3}$/.test(error.code) || CODIGOS_CONEXION_BASE_DATOS.has(error.code);
}

function traducirErrorBaseDatos(error) {
  if (error instanceof ConflictoDeHorario) {
    throw new AppError(error.message, 409, 'CONFLICTO_HORARIO');
  }
  const codigo = error && typeof error === 'object' ? error.code : undefined;
  if (codigo === '23514') {
    throw new AppError(
      'Los datos no cumplen las restricciones de la cita.',
      400,
      'DATOS_INVALIDOS'
    );
  }
  if (esErrorBaseDatos(error)) {
    throw new AppError(
      'No fue posible completar la operación en la base de datos. Intenta de nuevo.',
      503,
      'BASE_DATOS_NO_DISPONIBLE'
    );
  }
  throw error;
}

async function conErroresBaseDatos(operacion) {
  try {
    return await operacion();
  } catch (error) {
    traducirErrorBaseDatos(error);
  }
}

function lanzarErrorOperacion(resultado, errores) {
  if (resultado.validar) return resultado;

  const status = errores[resultado.codigo];
  if (status === undefined) {
    throw new Error(`Código de error de operación de cita no reconocido: ${resultado.codigo}`);
  }
  throw new AppError(resultado.mensaje, status, resultado.codigo);
}

function sumarDias(fecha, dias) {
  const resultado = new Date(`${fecha}T00:00:00Z`);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
}

function obtenerFechaBogota(fecha) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(fecha);
  const valores = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return `${valores.year}-${valores.month}-${valores.day}`;
}

function obtenerSemanaActualBogota(ahora) {
  const hoy = obtenerFechaBogota(ahora);
  const dia = new Date(`${hoy}T00:00:00Z`).getUTCDay();
  const diasDesdeLunes = (dia + 6) % 7;
  const desde = sumarDias(hoy, -diasDesdeLunes);
  return { desde, hasta: sumarDias(desde, 6) };
}

function crearServicioCitas({
  db,
  ahora = () => new Date(),
  auditoria = auditoriaRepo,
  enTransaccion = ejecutarEnTransaccion,
}) {
  // La cita y su registro en la bitácora se guardan juntos o no se guardan (ADR 0019). Los
  // rechazos se lanzan dentro de la transacción para que se revierta.
  async function agendar(datos) {
    return enTransaccion(db, async (cliente) => {
      const cita = await agendarEn(cliente, datos);
      await auditoria.registrar(cliente, {
        actor_id: datos.ejecutorId,
        titular_id: datos.titularId,
        accion: 'cita.agendar',
        entidad_id: cita.id,
        origen: datos.origen,
      });
      return cita;
    });
  }

  async function agendarEn(cliente, datos) {
    const resultado = await agendarCita(cliente, datos, ahora());
    if (resultado.validar) return resultado.cita;

    const status = ERRORES_AGENDAMIENTO[resultado.codigo];
    if (status === undefined) {
      throw new Error(`Código de error de agendarCita no reconocido: ${resultado.codigo}`);
    }

    throw new AppError(resultado.mensaje, status, resultado.codigo);
  }

  async function listar(
    usuario,
    filtros,
    {
      incluirCitasComoPaciente = true,
      paginar = true,
      hastaExclusiva = false,
    } = {}
  ) {
    const alcance = {};
    if (usuario.rol === 'paciente') alcance.pacienteId = usuario.id;
    if (usuario.rol === 'profesional') {
      alcance.profesionalUsuarioId = usuario.id;
      alcance.incluirCitasComoPaciente = incluirCitasComoPaciente;
    }

    const pagina = filtros.pagina ?? 1;
    const limite = filtros.limite ?? 50;
    const resultado = await citasRepository.listar(db, {
      ...alcance,
      desde: filtros.desde,
      hasta: filtros.hasta,
      hastaExclusiva,
      limite: paginar ? limite : null,
      offset: paginar ? (pagina - 1) * limite : 0,
    });
    return {
      datos: resultado.datos,
      pagina,
      limite: paginar ? limite : null,
      total: resultado.total,
    };
  }

  async function obtenerPorId(usuario, citaId) {
    const cita = await obtenerCitaEnAlcance(usuario, citaId, 'citas:consultar');

    const citaPublica = { ...cita };
    delete citaPublica.profesional_usuario_id;
    return citaPublica;
  }

  async function obtenerCitaEnAlcance(usuario, citaId, accion) {
    const cita = await citasRepository.buscarParaConsultaPorId(db, citaId);
    if (!cita || !puedeSobre(usuario, accion, cita)) {
      throw new AppError('La cita indicada no existe.', 404, 'CITA_NO_ENCONTRADA');
    }
    return cita;
  }

  // Ejecuta un cambio sobre una cita existente y lo registra en la misma transacción.
  async function cambiarYRegistrar(usuario, cita, accion, errores, cambiar) {
    return enTransaccion(db, async (cliente) => {
      const { cita: cambiada } = lanzarErrorOperacion(await cambiar(cliente), errores);
      await auditoria.registrar(cliente, {
        actor_id: usuario.id,
        titular_id: cita.paciente_id,
        accion,
        entidad_id: cita.id,
        origen: origenDe(usuario.id, cita.paciente_id),
      });
      return { ...cambiada, paciente_nombre: cita.paciente_nombre };
    });
  }

  async function reprogramar(usuario, { citaId, nuevoInicio, motivo }) {
    return conErroresBaseDatos(async () => {
      const cita = await obtenerCitaEnAlcance(usuario, citaId, 'citas:reprogramar');
      return cambiarYRegistrar(usuario, cita, 'cita.reprogramar', ERRORES_REPROGRAMACION, (cliente) =>
        reprogramarCita(cliente, {
          citaId,
          ejecutorId: usuario.id,
          ejecutorEsProfesional: usuario.rol === 'profesional'
            && mismoId(usuario.id, cita.profesional_usuario_id),
          nuevoInicio,
          motivo,
        }, ahora()));
    });
  }

  async function cancelar(usuario, { citaId, motivo }) {
    return conErroresBaseDatos(async () => {
      const cita = await obtenerCitaEnAlcance(usuario, citaId, 'citas:cancelar');
      return cambiarYRegistrar(usuario, cita, 'cita.cancelar', ERRORES_CANCELACION, (cliente) =>
        cancelarCita(cliente, { citaId, ejecutorId: usuario.id, motivo }, ahora()));
    });
  }

  async function listarCronograma(usuario, filtros = {}) {
    if (usuario.rol !== 'profesional') {
      throw new AppError(
        'Solo los profesionales pueden consultar su cronograma.',
        403,
        'SIN_PERMISO'
      );
    }

    const rango = filtros.desde && filtros.hasta
      ? filtros
      : obtenerSemanaActualBogota(ahora());
    const desde = new Date(`${rango.desde}T00:00:00-05:00`);
    const hasta = new Date(`${sumarDias(rango.hasta, 1)}T00:00:00-05:00`);
    const resultado = await listar(
      usuario,
      { desde, hasta },
      {
        incluirCitasComoPaciente: false,
        paginar: false,
        hastaExclusiva: true,
      }
    );
    return resultado.datos;
  }

  return { agendar, listar, obtenerPorId, reprogramar, cancelar, listarCronograma };
}

module.exports = { crearServicioCitas, esErrorBaseDatos };
