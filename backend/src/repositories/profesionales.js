async function crear(cliente, { usuario_id, especialidad }) {
  const { rows } = await cliente.query(
    `INSERT INTO profesionales (usuario_id, especialidad)
     VALUES ($1, $2)
     RETURNING id, usuario_id, especialidad`,
    [usuario_id, especialidad]
  );
  return rows[0];
}

async function buscarPorId(db, id) {
  const { rows } = await db.query(
    `SELECT id, usuario_id, especialidad, activo
     FROM profesionales
     WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

async function listarActivos(db, especialidad = null) {
  const { rows } = await db.query(
    `SELECT p.id, u.nombre_completo, p.especialidad
     FROM profesionales p
     JOIN usuarios u ON u.id = p.usuario_id
     WHERE p.activo = TRUE
       AND u.activo = TRUE
       AND ($1::text IS NULL OR p.especialidad = $1)
     ORDER BY u.nombre_completo, p.id`,
    [especialidad]
  );
  return rows;
}

module.exports = { crear, buscarPorId, listarActivos };
