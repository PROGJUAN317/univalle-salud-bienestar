-- 001_usuarios_demo.sql
-- Cuentas FICTICIAS para ver cada vista del sitio en desarrollo (paciente, profesional, administrador).
-- Contraseña de las cuatro: Demo12345
-- Se puede ejecutar varias veces (no duplica). NUNCA correr con --seed contra una base real/producción.

INSERT INTO usuarios (tipo_documento, numero_documento, nombre_completo, fecha_nacimiento, correo,
                      contrasena_hash, rol, vinculo, activo, debe_cambiar_contrasena)
VALUES
  ('CC', '900000001', 'Admin Demo Bienestar',    '1985-03-10', 'admin.demo@correounivalle.edu.co',
   '$2b$12$YuvlRx5gWSf2sv5fbA6gBOMTZdiT5DB1e48zN/ZiSocyK0jIjMrfS', 'administrador', 'trabajador', TRUE, FALSE),
  ('CC', '800000001', 'Laura Mendoza Demo',      '1990-07-22', 'profesional.demo@correounivalle.edu.co',
   '$2b$12$YuvlRx5gWSf2sv5fbA6gBOMTZdiT5DB1e48zN/ZiSocyK0jIjMrfS', 'profesional',   'trabajador', TRUE, FALSE),
  ('CC', '800000002', 'Andrés Rojas Demo',       '1988-04-15', 'odontologia.demo@correounivalle.edu.co',
   '$2b$12$YuvlRx5gWSf2sv5fbA6gBOMTZdiT5DB1e48zN/ZiSocyK0jIjMrfS', 'profesional',   'trabajador', TRUE, FALSE),
  ('CC', '700000001', 'Camila Paciente Demo',    '2002-11-05', 'paciente.demo@correounivalle.edu.co',
   '$2b$12$YuvlRx5gWSf2sv5fbA6gBOMTZdiT5DB1e48zN/ZiSocyK0jIjMrfS', 'paciente',      'estudiante', TRUE, FALSE)
ON CONFLICT DO NOTHING;
