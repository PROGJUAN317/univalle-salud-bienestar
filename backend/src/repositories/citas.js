const { ConflictoDeHorario } = require('../errors/conflicto-de-horario');

const CODIGOS_CONFLICTO_HORARIO = ['23P01', '40P01'];

function esConflictoDeHorario(error) {
  // En reservas simultáneas, PostgreSQL puede reportar un deadlock en vez del conflicto de exclusión.
  return CODIGOS_CONFLICTO_HORARIO.includes(error.code);
}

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
    if (esConflictoDeHorario(error)) {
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
    if (esConflictoDeHorario(error)) {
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

async function buscarParaConsultaPorId(db, id) {
  const { rows } = await db.query(
    `SELECT c.id, c.paciente_id, c.profesional_id, c.inicio, c.fin, c.motivo, c.estado,
            c.origen, c.creada_por_id, c.cancelada_por_id, c.cancelada_en,
            c.motivo_cancelacion, c.creado_en, p.usuario_id AS profesional_usuario_id,
            u.nombre_completo AS paciente_nombre
     FROM citas c
     JOIN profesionales p ON p.id = c.profesional_id
     JOIN usuarios u ON u.id = c.paciente_id
     WHERE c.id = $1`,
    [id]
  );
  return rows[0] || null;
}

async function listar(db, {
  pacienteId = null,
  profesionalUsuarioId = null,
  incluirCitasComoPaciente = false,
  desde = null,
  hasta = null,
  hastaExclusiva = false,
  limite = null,
  offset = 0,
} = {}) {
  const parametros = [
    pacienteId,
    profesionalUsuarioId,
    desde,
    hasta,
    incluirCitasComoPaciente,
    hastaExclusiva,
  ];
  const filtros = `WHERE ($1::bigint IS NULL OR c.paciente_id = $1)
       AND (
         $2::bigint IS NULL
         OR p.usuario_id = $2
         OR ($5::boolean AND c.paciente_id = $2)
       )
       AND ($3::timestamptz IS NULL OR c.inicio >= $3)
       AND (
         $4::timestamptz IS NULL
         OR ($6::boolean AND c.inicio < $4)
         OR (NOT $6::boolean AND c.inicio <= $4)
       )`;
  const [conteo, resultado] = await Promise.all([
    db.query(
      `SELECT count(*) AS total
       FROM citas c
       JOIN profesionales p ON p.id = c.profesional_id
       ${filtros}`,
      parametros
    ),
    db.query(
      `SELECT c.id, c.paciente_id, c.profesional_id, c.inicio, c.fin, c.motivo, c.estado,
              c.origen, c.creada_por_id, c.cancelada_por_id, c.cancelada_en,
              c.motivo_cancelacion, c.creado_en, u.nombre_completo AS paciente_nombre
       FROM citas c
       JOIN profesionales p ON p.id = c.profesional_id
       JOIN usuarios u ON u.id = c.paciente_id
       ${filtros}
       ORDER BY c.inicio, c.id
       LIMIT $7 OFFSET $8`,
      [...parametros, limite, offset]
    ),
  ]);
  return {
    datos: resultado.rows,
    total: Number(conteo.rows[0].total),
  };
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

module.exports = {
  crear,
  cancelar,
  reprogramar,
  buscarPorId,
  buscarParaConsultaPorId,
  listar,
  listarActivasDelProfesional,
};
