async function crear(cliente, { usuario_id, especialidad }) {
  const { rows } = await cliente.query(
    `INSERT INTO profesionales (usuario_id, especialidad)
     VALUES ($1, $2)
     RETURNING id, usuario_id, especialidad`,
    [usuario_id, especialidad]
  );
  return rows[0];
}

module.exports = { crear };
