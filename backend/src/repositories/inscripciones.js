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

module.exports = {
  InscripcionDuplicada,
  crear,
  contarActivasPorEvento,
  buscarActivaPorEventoYUsuario,
  buscarPorId,
  cancelar,
};
