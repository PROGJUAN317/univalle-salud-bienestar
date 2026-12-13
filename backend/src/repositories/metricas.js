// Solo conteos. Una única sentencia, para que todas las cifras sean del mismo instante.
async function contar(db) {
  const { rows } = await db.query(
    `WITH u AS (
       SELECT COUNT(*) FILTER (WHERE activo)::int AS activos,
              COUNT(*) FILTER (WHERE NOT activo)::int AS inactivos,
              COUNT(*) FILTER (WHERE activo AND rol = 'paciente')::int AS pacientes,
              COUNT(*) FILTER (WHERE activo AND rol = 'profesional')::int AS profesionales,
              COUNT(*) FILTER (WHERE activo AND rol = 'administrador')::int AS administradores,
              COUNT(*) FILTER (WHERE activo AND vinculo = 'estudiante')::int AS estudiantes,
              COUNT(*) FILTER (WHERE activo AND vinculo = 'trabajador')::int AS trabajadores
       FROM usuarios
     ), c AS (
       SELECT COUNT(*) FILTER (WHERE c.estado = 'activa')::int AS activas,
              COUNT(*) FILTER (WHERE c.estado = 'cancelada')::int AS canceladas,
              COUNT(*) FILTER (WHERE c.estado = 'activa' AND c.inicio > now())::int AS proximas,
              COUNT(*) FILTER (WHERE c.estado = 'activa' AND c.inicio > now()
                                 AND p.especialidad = 'psicologia')::int AS psicologia,
              COUNT(*) FILTER (WHERE c.estado = 'activa' AND c.inicio > now()
                                 AND p.especialidad = 'odontologia')::int AS odontologia
       FROM citas c JOIN profesionales p ON p.id = c.profesional_id
     ), e AS (
       SELECT COUNT(*)::int AS proximos, COALESCE(SUM(cupos), 0)::int AS cupos
       FROM eventos WHERE estado = 'activo' AND fecha_hora > now()
     ), i AS (
       SELECT COUNT(*)::int AS ocupados
       FROM inscripciones i JOIN eventos ev ON ev.id = i.evento_id
       WHERE i.estado = 'activa' AND ev.estado = 'activo' AND ev.fecha_hora > now()
     )
     SELECT u.*, c.*, e.*, i.* FROM u, c, e, i`
  );
  return rows[0];
}

module.exports = { contar };
