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

module.exports = { crear, buscarPorId };
