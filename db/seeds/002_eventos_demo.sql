-- 002_eventos_demo.sql
-- Eventos e inscripciones FICTICIOS para ver la agenda comunitaria en desarrollo.
-- Requiere las cuentas demo de 001_usuarios_demo.sql. Las fechas son relativas al día en que se
-- ejecuta (hora de Bogotá), así que los eventos futuros siguen siéndolo.
-- Se puede ejecutar varias veces (no duplica). `npm run seed` se niega a correr con NODE_ENV=production.
--
--   * Taller de manejo del estrés: futuro, con cupos (20 cupos, 1 activa y 1 cancelada).
--   * Jornada de pausas activas: futuro, casi lleno (3 cupos, 2 activas; queda 1).
--   * Charla de alimentación saludable: cancelado; su inscripción se conserva (decisión 2).

WITH admin AS (
  SELECT id FROM usuarios WHERE correo = 'admin.demo@correounivalle.edu.co'
), hoy AS (
  SELECT date_trunc('day', now() AT TIME ZONE 'America/Bogota') AS dia
), nuevos (nombre, descripcion, dias, hora, cupos, estado) AS (
  VALUES
    ('Taller de manejo del estrés', 'Técnicas de respiración y organización del tiempo para la época de parciales.', 14, 15, 20, 'activo'),
    ('Jornada de pausas activas', 'Ejercicios cortos de estiramiento para quienes pasan muchas horas sentados.', 7, 10, 3, 'activo'),
    ('Charla de alimentación saludable', 'Cómo armar almuerzos balanceados con poco presupuesto.', 21, 16, 15, 'cancelado')
)
INSERT INTO eventos (nombre, descripcion, fecha_hora, cupos, estado, creado_por_id)
SELECT n.nombre, n.descripcion,
       (hoy.dia + make_interval(days => n.dias, hours => n.hora)) AT TIME ZONE 'America/Bogota',
       n.cupos, n.estado, admin.id
FROM nuevos n CROSS JOIN admin CROSS JOIN hoy
WHERE NOT EXISTS (SELECT 1 FROM eventos e WHERE e.nombre = n.nombre);

-- Una inscripción por persona y evento: si ya hay una (activa o cancelada), no se agrega otra.
WITH personas AS (
  SELECT
    (SELECT id FROM usuarios WHERE correo = 'admin.demo@correounivalle.edu.co') AS admin_id,
    (SELECT id FROM usuarios WHERE correo = 'profesional.demo@correounivalle.edu.co') AS profesional_id,
    (SELECT id FROM usuarios WHERE correo = 'paciente.demo@correounivalle.edu.co') AS paciente_id
), nuevas (evento, titular, origen, cancelada) AS (
  VALUES
    ('Taller de manejo del estrés', 'paciente', 'autogestion', FALSE),
    ('Taller de manejo del estrés', 'profesional', 'autogestion', TRUE),
    ('Jornada de pausas activas', 'paciente', 'administrativa', FALSE),
    ('Jornada de pausas activas', 'profesional', 'autogestion', FALSE),
    ('Charla de alimentación saludable', 'paciente', 'autogestion', FALSE)
), resueltas AS (
  SELECT e.id AS evento_id,
         CASE n.titular WHEN 'paciente' THEN p.paciente_id ELSE p.profesional_id END AS usuario_id,
         n.origen, n.cancelada, p.admin_id
  FROM nuevas n
  JOIN eventos e ON e.nombre = n.evento
  CROSS JOIN personas p
)
INSERT INTO inscripciones (evento_id, usuario_id, estado, origen, inscrita_por_id, cancelada_por_id, cancelada_en)
SELECT r.evento_id, r.usuario_id,
       CASE WHEN r.cancelada THEN 'cancelada' ELSE 'activa' END,
       r.origen,
       CASE WHEN r.origen = 'administrativa' THEN r.admin_id ELSE r.usuario_id END,
       CASE WHEN r.cancelada THEN r.usuario_id END,
       CASE WHEN r.cancelada THEN now() END
FROM resueltas r
WHERE r.usuario_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM inscripciones i WHERE i.evento_id = r.evento_id AND i.usuario_id = r.usuario_id
  );
