-- 003_profesionales_demo.sql
-- Perfiles profesionales FICTICIOS: uno de psicología y uno de odontología, para poder agendar citas
-- en una base recién creada. Requiere las cuentas demo de 001_usuarios_demo.sql.
-- Se puede ejecutar varias veces (no duplica). `npm run seed` se niega a correr con NODE_ENV=production.

INSERT INTO profesionales (usuario_id, especialidad)
SELECT u.id, demo.especialidad
FROM (VALUES
  ('profesional.demo@correounivalle.edu.co', 'psicologia'),
  ('odontologia.demo@correounivalle.edu.co', 'odontologia')
) AS demo (correo, especialidad)
JOIN usuarios u ON u.correo = demo.correo AND u.rol = 'profesional'
ON CONFLICT (usuario_id) DO NOTHING;
