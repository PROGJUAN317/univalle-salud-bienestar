const { ConflictoDeHorario } = require('../errors/conflicto-de-horario');

async function crear(db, {
  paciente_id,
  profesional_id,
  inicio,
  fin,
  motivo,
  origen,
  creada_por_id,
}) {
  try {
    const { rows } = await db.query(
      `INSERT INTO citas (
         paciente_id, profesional_id, inicio, fin, motivo, origen, creada_por_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, paciente_id, profesional_id, inicio, fin, motivo, estado, origen,
                 creada_por_id, cancelada_por_id, cancelada_en, motivo_cancelacion, creado_en`,
      [
        paciente_id,
        profesional_id,
        inicio,
        fin,
        motivo === undefined ? null : motivo,
        origen,
        creada_por_id,
      ]
    );
    return rows[0];
  } catch (error) {
    if (error.code === '23P01') {
      throw new ConflictoDeHorario(error);
    }
    throw error;
  }
}

async function buscarPorId(db, id) {
  const { rows } = await db.query(
    `SELECT id, paciente_id, profesional_id, inicio, fin, motivo, estado, origen,
            creada_por_id, cancelada_por_id, cancelada_en, motivo_cancelacion, creado_en
     FROM citas
     WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

module.exports = { crear, buscarPorId };
