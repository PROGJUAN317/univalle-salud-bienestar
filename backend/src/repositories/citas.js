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

async function cancelar(db, { id, cancelada_por_id, motivo_cancelacion }) {
  const { rows } = await db.query(
    `UPDATE citas
     SET estado = 'cancelada',
         cancelada_por_id = $2,
         cancelada_en = now(),
         motivo_cancelacion = $3
     WHERE id = $1
       AND estado = 'activa'
     RETURNING id, paciente_id, profesional_id, inicio, fin, motivo, estado, origen,
               creada_por_id, cancelada_por_id, cancelada_en, motivo_cancelacion, creado_en`,
    [id, cancelada_por_id, motivo_cancelacion]
  );
  return rows[0] || null;
}

async function reprogramar(db, { id, inicio, fin }) {
  try {
    const { rows } = await db.query(
      `UPDATE citas
       SET inicio = $2,
           fin = $3
       WHERE id = $1
         AND estado = 'activa'
       RETURNING id, paciente_id, profesional_id, inicio, fin, motivo, estado, origen,
                 creada_por_id, cancelada_por_id, cancelada_en, motivo_cancelacion, creado_en`,
      [id, inicio, fin]
    );
    return rows[0] || null;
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

async function listarActivasDelProfesional(db, profesionalId, desde, hasta) {
  const { rows } = await db.query(
    `SELECT id, profesional_id, inicio, fin, estado
     FROM citas
     WHERE profesional_id = $1
       AND estado = 'activa'
       AND inicio < $3
       AND fin > $2
     ORDER BY inicio`,
    [profesionalId, desde, hasta]
  );
  return rows;
}

module.exports = { crear, cancelar, reprogramar, buscarPorId, listarActivasDelProfesional };
