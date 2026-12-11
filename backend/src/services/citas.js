const { AppError } = require('../middlewares/errors');
const citasRepository = require('../repositories/citas');
const { puedeSobre } = require('./permisos');
const { agendarCita } = require('./agendar-cita');

const ERRORES_AGENDAMIENTO = Object.freeze({
  DATOS_INVALIDOS: 400,
  FRANJA_INVALIDA: 400,
  PROFESIONAL_NO_ENCONTRADO: 404,
  PROFESIONAL_INACTIVO: 404,
  TITULAR_ES_PROFESIONAL: 409,
  CONFLICTO_HORARIO: 409,
});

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

function crearServicioCitas({ db, ahora = () => new Date() }) {
  async function agendar(datos) {
    const resultado = await agendarCita(db, datos);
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
    const cita = await citasRepository.buscarParaConsultaPorId(db, citaId);
    if (!cita || !puedeSobre(usuario, 'citas:consultar', cita)) {
      throw new AppError('La cita indicada no existe.', 404, 'CITA_NO_ENCONTRADA');
    }

    const citaPublica = { ...cita };
    delete citaPublica.profesional_usuario_id;
    return citaPublica;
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

  return { agendar, listar, obtenerPorId, listarCronograma };
}

module.exports = { crearServicioCitas };
