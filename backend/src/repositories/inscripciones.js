// Cada función recibe el cliente (o el pool) para poder usarse dentro de una transacción.

const COLUMNAS = `id, evento_id, usuario_id, estado, origen, inscrita_por_id,
                  cancelada_por_id, cancelada_en, creada_en`;

// La persona ya tiene una inscripción activa en el evento (regla 4).
class InscripcionDuplicada extends Error {
  constructor() {
    super('Ya existe una inscripción activa de esta persona en el evento.');
    this.name = 'InscripcionDuplicada';
  }
}

// Si falla dentro de una transacción, Postgres la deja abortada: quien llama debe revertirla.
async function crear(db, { evento_id, usuario_id, origen, inscrita_por_id }) {
  try {
    const { rows } = await db.query(
      `INSERT INTO inscripciones (evento_id, usuario_id, origen, inscrita_por_id)
       VALUES ($1, $2, $3, $4)
       RETURNING ${COLUMNAS}`,
      [evento_id, usuario_id, origen, inscrita_por_id]
    );
    return rows[0];
  } catch (error) {
    if (error.code === '23505' && error.constraint === 'inscripciones_activa_unica') {
      throw new InscripcionDuplicada();
    }
    throw error;
  }
}

// COUNT devuelve BIGINT, que pg entrega como texto; la regla de cupos exige un entero.
async function contarActivasPorEvento(db, eventoId) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM inscripciones
     WHERE evento_id = $1 AND estado = 'activa'`,
    [eventoId]
  );
  return rows[0].total;
}

async function buscarActivaPorEventoYUsuario(db, { evento_id, usuario_id }) {
  const { rows } = await db.query(
    `SELECT ${COLUMNAS}
     FROM inscripciones
     WHERE evento_id = $1 AND usuario_id = $2 AND estado = 'activa'`,
    [evento_id, usuario_id]
  );
  return rows[0] || null;
}

async function buscarPorId(db, id) {
  const { rows } = await db.query(
    `SELECT ${COLUMNAS}
     FROM inscripciones
     WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

// Solo cancela si sigue activa; si no existe o ya estaba cancelada, devuelve null
// y conserva los datos de la primera cancelación.
async function cancelar(db, { id, cancelada_por_id }) {
  const { rows } = await db.query(
    `UPDATE inscripciones
     SET estado = 'cancelada', cancelada_por_id = $2, cancelada_en = now()
     WHERE id = $1 AND estado = 'activa'
     RETURNING ${COLUMNAS}`,
    [id, cancelada_por_id]
  );
  return rows[0] || null;
}

// Lista inscripciones con los datos de su evento; cada filtro es opcional (undefined = sin filtrar).
// Trae el estado del evento para que la interfaz marque las de eventos cancelados.
async function listar(db, { usuario_id, evento_id, estado } = {}) {
  const { rows } = await db.query(
    `SELECT i.id, i.evento_id, i.usuario_id, i.estado, i.origen, i.inscrita_por_id,
            i.cancelada_por_id, i.cancelada_en, i.creada_en,
            e.nombre AS evento_nombre, e.fecha_hora AS evento_fecha_hora, e.estado AS evento_estado
     FROM inscripciones i
     JOIN eventos e ON e.id = i.evento_id
     WHERE ($1::bigint IS NULL OR i.usuario_id = $1)
       AND ($2::bigint IS NULL OR i.evento_id = $2)
       AND ($3::text IS NULL OR i.estado = $3)
     ORDER BY e.fecha_hora, i.id`,
    [usuario_id ?? null, evento_id ?? null, estado ?? null]
  );
  return rows;
}

// Participantes de un evento con su nombre, para el administrador. Solo el nombre: ni documento
// ni correo (minimización de datos). Primero las activas y luego en orden de inscripción.
async function listarParticipantes(db, eventoId) {
  const { rows } = await db.query(
    `SELECT i.id, i.usuario_id, u.nombre_completo, i.estado, i.origen, i.creada_en, i.cancelada_en
     FROM inscripciones i
     JOIN usuarios u ON u.id = i.usuario_id
     WHERE i.evento_id = $1
     ORDER BY (i.estado = 'activa') DESC, i.creada_en, i.id`,
    [eventoId]
  );
  return rows;
}

module.exports = {
  InscripcionDuplicada,
  listar,
  listarParticipantes,
  crear,
  contarActivasPorEvento,
  buscarActivaPorEventoYUsuario,
  buscarPorId,
  cancelar,
};
