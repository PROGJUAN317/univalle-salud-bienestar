const { AppError } = require('../middlewares/errors');
const auditoriaRepo = require('../repositories/auditoria');
const eventosRepo = require('../repositories/eventos');
const inscripcionesRepo = require('../repositories/inscripciones');
const { ejecutarEnTransaccion } = require('../repositories/transacciones');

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
  sinCambios: 'Indica al menos un dato para cambiar: nombre, descripcion, fecha_hora o cupos.',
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
  auditoria = auditoriaRepo,
  ahora = () => new Date(),
  enTransaccion = ejecutarEnTransaccion,
}) {
  // Un evento no tiene una persona afectada, así que se guarda sin titular (ADR 0019).
  const registrar = (cliente, accion, eventoId, actorId) => auditoria.registrar(cliente, {
    actor_id: actorId,
    accion,
    entidad_id: eventoId,
    origen: 'administrativa',
  });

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

  // Reúne todos los errores para que la persona corrija el formulario de una vez, con el mismo
  // formato de detalles que los errores de validación de Zod. Al editar solo se revisan los
  // campos que llegaron (los demás vienen como undefined). Devuelve los datos ya limpios.
  function validar({ nombre, descripcion, fecha_hora, cupos }, { parcial = false } = {}) {
    const revisar = (valor) => !parcial || valor !== undefined;
    const nombreLimpio = typeof nombre === 'string' ? nombre.trim() : '';
    const descripcionLimpia = typeof descripcion === 'string' ? descripcion.trim() : '';
    const fecha = revisar(fecha_hora) ? interpretarFechaHora(fecha_hora) : undefined;

    const detalles = [];
    if (revisar(nombre) && !nombreLimpio) detalles.push({ campo: 'nombre', mensaje: MENSAJES.nombre });
    if (revisar(cupos) && (!Number.isInteger(cupos) || cupos <= 0)) {
      detalles.push({ campo: 'cupos', mensaje: MENSAJES.cupos });
    }
    if (revisar(fecha_hora)) {
      if (!fecha) {
        detalles.push({ campo: 'fecha_hora', mensaje: MENSAJES.fechaInvalida });
      } else if (fecha <= ahora()) {
        // Comparación de instantes: da lo mismo en America/Bogota que en UTC.
        // Un evento que empieza justo ahora no es futuro.
        detalles.push({ campo: 'fecha_hora', mensaje: MENSAJES.fechaPasada });
      }
    }
    if (detalles.length) throw new AppError('Hay datos por corregir.', 400, 'DATOS_INVALIDOS', detalles);

    const limpios = {};
    if (revisar(nombre)) limpios.nombre = nombreLimpio;
    if (revisar(descripcion)) limpios.descripcion = descripcionLimpia || null;
    if (revisar(fecha_hora)) limpios.fecha_hora = fecha;
    if (revisar(cupos)) limpios.cupos = cupos;
    return limpios;
  }

  // Recibe ya resuelto quién crea el evento: que sea administrador se comprueba en la ruta.
  async function crearEvento({ nombre, descripcion, fecha_hora, cupos, creadoPorId }) {
    const datos = validar({ nombre, descripcion, fecha_hora, cupos });
    return enTransaccion(db, async (cliente) => {
      const evento = await eventos.crear(cliente, { ...datos, creado_por_id: creadoPorId });
      await registrar(cliente, 'evento.crear', evento.id, creadoPorId);
      return evento;
    });
  }

  // Edición parcial. Dentro de una transacción se bloquea la fila del evento, igual que al
  // inscribirse: así nadie ocupa un cupo entre el conteo y el cambio, y los cupos nunca quedan
  // por debajo de las inscripciones activas (regla 3).
  async function editarEvento(id, cambios, actorId) {
    if (!['nombre', 'descripcion', 'fecha_hora', 'cupos'].some((campo) => cambios[campo] !== undefined)) {
      throw new AppError(MENSAJES.sinCambios, 400, 'DATOS_INVALIDOS');
    }
    return enTransaccion(db, async (cliente) => {
      const evento = await eventos.bloquearPorId(cliente, id);
      if (!evento) throw new AppError('El evento no existe.', 404, 'EVENTO_NO_ENCONTRADO');
      if (evento.estado === 'cancelado') {
        throw new AppError('Este evento fue cancelado.', 409, 'EVENTO_NO_DISPONIBLE');
      }
      if (new Date(evento.fecha_hora) <= ahora()) {
        throw new AppError('Este evento ya ocurrió.', 409, 'EVENTO_NO_DISPONIBLE');
      }

      const datos = validar(cambios, { parcial: true });
      const ocupados = await inscripciones.contarActivasPorEvento(cliente, id);
      if (datos.cupos !== undefined && datos.cupos < ocupados) {
        throw new AppError(
          `Los cupos no pueden ser menos que las ${ocupados} inscripciones activas.`,
          409,
          'CUPOS_MENORES_QUE_INSCRITOS'
        );
      }

      const actualizado = await eventos.actualizar(cliente, id, {
        nombre: evento.nombre,
        descripcion: evento.descripcion,
        fecha_hora: evento.fecha_hora,
        cupos: evento.cupos,
        ...datos,
      });
      await registrar(cliente, 'evento.editar', id, actorId);
      return aPublico(actualizado, ocupados);
    });
  }

  // Recibe ya comprobado que quien cancela es administrador (en la ruta). Las inscripciones
  // existentes no se tocan (decisión 2): se siguen mostrando, marcadas como evento cancelado.
  async function cancelarEvento(id, actorId) {
    return enTransaccion(db, async (cliente) => {
      const cancelado = await eventos.cancelar(cliente, id, ahora());
      if (!cancelado) {
        // Solo se llega aquí si no se canceló: se busca el evento para dar el motivo exacto.
        const evento = await eventos.buscarPorId(cliente, id);
        if (!evento) throw new AppError('El evento no existe.', 404, 'EVENTO_NO_ENCONTRADO');
        if (evento.estado === 'cancelado') {
          throw new AppError('Este evento ya fue cancelado.', 409, 'EVENTO_YA_CANCELADO');
        }
        throw new AppError('Este evento ya ocurrió.', 409, 'EVENTO_NO_DISPONIBLE');
      }
      await registrar(cliente, 'evento.cancelar', id, actorId);
      const ocupados = await inscripciones.contarActivasPorEvento(cliente, id);
      return aPublico(cancelado, ocupados);
    });
  }

  // Recibe ya comprobado que quien consulta es administrador (en la ruta). Incluye las
  // inscripciones canceladas, con su estado, para ver quién se retiró.
  async function listarParticipantes(id) {
    const evento = await eventos.buscarPorId(db, id);
    if (!evento) throw new AppError('El evento no existe.', 404, 'EVENTO_NO_ENCONTRADO');
    return inscripciones.listarParticipantes(db, id);
  }

  return { crearEvento, listarEventos, obtenerEvento, cancelarEvento, editarEvento, listarParticipantes };
}

module.exports = { crearServicioEventos, MENSAJES };
