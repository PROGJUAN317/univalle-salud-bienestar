# Datos de ejemplo

Scripts SQL con datos **ficticios** para desarrollar y probar (nunca datos reales de personas).
Ejecutar: `npm run seed` (desde `backend/`), después de `npm run migrate`.

| Archivo | Contenido |
| --- | --- |
| `001_usuarios_demo.sql` | Cuentas demo de paciente, profesionales (psicología y odontología) y administrador (la contraseña de prueba está en el comentario del archivo). |
| `002_eventos_demo.sql` | Tres eventos (uno con cupos, uno casi lleno y uno cancelado) con inscripciones de las cuentas demo. Las fechas se calculan desde el día en que se ejecuta. |
| `003_profesionales_demo.sql` | Perfiles profesionales (uno de psicología y uno de odontología) de las cuentas demo, para poder agendar citas. |

Los scripts se pueden ejecutar varias veces sin duplicar datos. `npm run seed` se niega a correr con `NODE_ENV=production`.
