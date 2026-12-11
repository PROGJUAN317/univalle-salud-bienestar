const { AppError } = require('../middlewares/errors');
const eventosRepo = require('../repositories/eventos');
const inscripcionesRepo = require('../repositories/inscripciones');

// Fecha y hora obligatorias; la zona (Z o ±HH:MM) es opcional.
const FORMATO_FECHA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;
const TIENE_ZONA = /(Z|[+-]\d{2}:\d{2})$/;
// Colombia no cambia de horario: America/Bogota es siempre UTC-5.
const ZONA_BOGOTA = '-05:00';

const MENSAJES = {
  nombre: 'Escribe el nombre del evento.',
  cupos: 'Los cupos deben ser un número entero mayor que 0.',
  fechaInvalida: 'Indica la fecha y la hora del evento, por ejemplo 2026-12-20T15:00.',
  fechaPasada: 'La fecha del evento debe ser futura.',
};

// Devuelve el instante del evento o null si no se puede interpretar.
// Sin zona horaria, la hora se entiende en America/Bogota y no en la del servidor.
function interpretarFechaHora(valor) {
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor;
  if (typeof valor !== 'string' || !FORMATO_FECHA_HORA.test(valor)) return null;
  // JavaScript convierte el 30 de febrero en el 2 de marzo: se rechaza un día que el mes no tiene.
  const [anio, mes, dia] = valor.slice(0, 10).split('-').map(Number);
  if (dia > new Date(Date.UTC(anio, mes, 0)).getUTCDate()) return null;
  const fecha = new Date(TIENE_ZONA.test(valor) ? valor : `${valor}${ZONA_BOGOTA}`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

// Lo que ve cualquier persona con sesión: sin quién creó el evento ni cuándo.
// cupos_restantes nunca es negativo, aunque la base tuviera más inscripciones que cupos.
function aPublico(evento, cuposOcupados) {
  return {
    id: evento.id,
    nombre: evento.nombre,
    descripcion: evento.descripcion,
    fecha_hora: evento.fecha_hora,
    cupos: evento.cupos,
    estado: evento.estado,
    cupos_ocupados: cuposOcupados,
    cupos_restantes: Math.max(evento.cupos - cuposOcupados, 0),
  };
}

// Los repositorios se reciben como dependencias para poder simularlos en las pruebas unitarias.
function crearServicioEventos({
  db,
  eventos = eventosRepo,
  inscripciones = inscripcionesRepo,
  ahora = () => new Date(),
}) {
  // Incluye los eventos cancelados con su estado, para que la interfaz los marque.
  async function listarEventos() {
    const lista = await eventos.listar(db);
    return lista.map((evento) => aPublico(evento, evento.cupos_ocupados));
  }

  async function obtenerEvento(id) {
    const evento = await eventos.buscarPorId(db, id);
    if (!evento) throw new AppError('El evento no existe.', 404, 'EVENTO_NO_ENCONTRADO');
    const ocupados = await inscripciones.contarActivasPorEvento(db, id);
    return aPublico(evento, ocupados);
  }

  // Recibe ya resuelto quién crea el evento: que sea administrador se comprueba en la ruta.
  async function crearEvento({ nombre, descripcion, fecha_hora, cupos, creadoPorId }) {
    const nombreLimpio = typeof nombre === 'string' ? nombre.trim() : '';
    const descripcionLimpia = typeof descripcion === 'string' ? descripcion.trim() : '';
    const fecha = interpretarFechaHora(fecha_hora);

    // Se reúnen todos los errores para que la persona corrija el formulario de una vez,
    // con el mismo formato de detalles que los errores de validación de Zod.
    const detalles = [];
    if (!nombreLimpio) detalles.push({ campo: 'nombre', mensaje: MENSAJES.nombre });
    if (!Number.isInteger(cupos) || cupos <= 0) detalles.push({ campo: 'cupos', mensaje: MENSAJES.cupos });
    if (!fecha) {
      detalles.push({ campo: 'fecha_hora', mensaje: MENSAJES.fechaInvalida });
    } else if (fecha <= ahora()) {
      // Comparación de instantes: da lo mismo en America/Bogota que en UTC.
      // Un evento que empieza justo ahora no es futuro.
      detalles.push({ campo: 'fecha_hora', mensaje: MENSAJES.fechaPasada });
    }
    if (detalles.length) throw new AppError('Hay datos por corregir.', 400, 'DATOS_INVALIDOS', detalles);

    return eventos.crear(db, {
      nombre: nombreLimpio,
      descripcion: descripcionLimpia || null,
      fecha_hora: fecha,
      cupos,
      creado_por_id: creadoPorId,
    });
  }

  // Recibe ya comprobado que quien cancela es administrador (en la ruta). Las inscripciones
  // existentes no se tocan (decisión 2): se siguen mostrando, marcadas como evento cancelado.
  async function cancelarEvento(id) {
    const cancelado = await eventos.cancelar(db, id, ahora());
    if (!cancelado) {
      // Solo se llega aquí si no se canceló: se busca el evento para dar el motivo exacto.
      const evento = await eventos.buscarPorId(db, id);
      if (!evento) throw new AppError('El evento no existe.', 404, 'EVENTO_NO_ENCONTRADO');
      if (evento.estado === 'cancelado') {
        throw new AppError('Este evento ya fue cancelado.', 409, 'EVENTO_YA_CANCELADO');
      }
      throw new AppError('Este evento ya ocurrió.', 409, 'EVENTO_NO_DISPONIBLE');
    }
    const ocupados = await inscripciones.contarActivasPorEvento(db, id);
    return aPublico(cancelado, ocupados);
  }

  return { crearEvento, listarEventos, obtenerEvento, cancelarEvento };
}

module.exports = { crearServicioEventos, MENSAJES };
