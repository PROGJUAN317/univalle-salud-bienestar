// Lista cerrada de acciones. Para registrar una operación nueva se agrega aquí.
const ACCIONES = Object.freeze([
  'usuario.crear',
  'usuario.cambiar_rol',
  'usuario.cambiar_estado',
  'profesional.crear',
  'cita.agendar',
  'cita.reprogramar',
  'cita.cancelar',
  'evento.crear',
  'evento.editar',
  'evento.cancelar',
  'inscripcion.crear',
  'inscripcion.cancelar',
]);

const CAMPOS = Object.freeze(['actor_id', 'titular_id', 'accion', 'entidad_id', 'origen']);

// Recibe el cliente de la TRANSACCIÓN de la operación: se guardan las dos o ninguna.
// Rechaza cualquier campo fuera de la lista, así que nadie puede guardar datos personales por
// descuido. El error nombra el campo, nunca su valor.
async function registrar(cliente, evento) {
  const extra = Object.keys(evento).find((campo) => !CAMPOS.includes(campo));
  if (extra) throw new Error(`Campo no permitido en la bitácora: ${extra}`);
  if (!ACCIONES.includes(evento.accion)) throw new Error('Acción no permitida en la bitácora.');

  const [entidad] = evento.accion.split('.');
  await cliente.query(
    `INSERT INTO auditoria (actor_id, titular_id, accion, entidad, entidad_id, origen)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [evento.actor_id, evento.titular_id ?? null, evento.accion, entidad, evento.entidad_id, evento.origen]
  );
}

// desde y hasta son días completos de Bogotá (YYYY-MM-DD). Los nombres se leen al consultar:
// no se guardan en la bitácora.
async function listar(db, { accion = null, desde = null, hasta = null, limite, offset }) {
  const filtros = `WHERE ($1::text IS NULL OR a.accion = $1)
       AND ($2::date IS NULL OR a.ocurrido_en >= $2::date::timestamp AT TIME ZONE 'America/Bogota')
       AND ($3::date IS NULL OR a.ocurrido_en < ($3::date + 1)::timestamp AT TIME ZONE 'America/Bogota')`;
  const parametros = [accion, desde, hasta];
  const [conteo, pagina] = await Promise.all([
    db.query(`SELECT COUNT(*)::int AS total FROM auditoria a ${filtros}`, parametros),
    db.query(
      `SELECT a.id, a.ocurrido_en, a.accion, a.entidad, a.entidad_id, a.origen,
              a.actor_id, actor.nombre_completo AS actor_nombre,
              a.titular_id, titular.nombre_completo AS titular_nombre
       FROM auditoria a
       LEFT JOIN usuarios actor ON actor.id = a.actor_id
       LEFT JOIN usuarios titular ON titular.id = a.titular_id
       ${filtros}
       ORDER BY a.ocurrido_en DESC, a.id DESC
       LIMIT $4 OFFSET $5`,
      [...parametros, limite, offset]
    ),
  ]);
  return { registros: pagina.rows, total: conteo.rows[0].total };
}

module.exports = { ACCIONES, registrar, listar };
