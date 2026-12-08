// Cada función recibe el cliente (o el pool) para poder usarse dentro de una transacción.

async function crear(db, { nombre, descripcion = null, fecha_hora, cupos, creado_por_id }) {
  const { rows } = await db.query(
    `INSERT INTO eventos (nombre, descripcion, fecha_hora, cupos, creado_por_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, nombre, descripcion, fecha_hora, cupos, estado, creado_por_id, creado_en`,
    [nombre, descripcion, fecha_hora, cupos, creado_por_id]
  );
  return rows[0];
}

async function buscarPorId(db, id) {
  const { rows } = await db.query(
    `SELECT id, nombre, descripcion, fecha_hora, cupos, estado, creado_por_id, creado_en
     FROM eventos
     WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

// Igual que buscarPorId, pero bloquea la fila hasta que termine la transacción. Así dos
// inscripciones simultáneas no pueden contar los mismos cupos libres (regla 3).
// Solo tiene efecto dentro de una transacción.
async function bloquearPorId(db, id) {
  const { rows } = await db.query(
    `SELECT id, nombre, descripcion, fecha_hora, cupos, estado, creado_por_id, creado_en
     FROM eventos
     WHERE id = $1
     FOR UPDATE`,
    [id]
  );
  return rows[0] || null;
}

// Cuenta las inscripciones activas en la misma consulta. COUNT devuelve BIGINT, que pg
// entrega como texto; se convierte a entero porque la regla de cupos exige un número.
async function listar(db) {
  const { rows } = await db.query(
    `SELECT e.id, e.nombre, e.descripcion, e.fecha_hora, e.cupos, e.estado,
            e.creado_por_id, e.creado_en, COUNT(i.id)::int AS cupos_ocupados
     FROM eventos e
     LEFT JOIN inscripciones i ON i.evento_id = e.id AND i.estado = 'activa'
     GROUP BY e.id
     ORDER BY e.fecha_hora, e.id`
  );
  return rows;
}

module.exports = { crear, buscarPorId, bloquearPorId, listar };
