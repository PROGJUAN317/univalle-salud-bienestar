const path = require('path');
const { Pool } = require('pg');
const citasRepository = require('../../src/repositories/citas');
const profesionalesRepository = require('../../src/repositories/profesionales');
const { agendarCita } = require('../../src/services/agendar-cita');
const { cancelarCita } = require('../../src/services/cancelar-cita');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const AHORA = new Date('2026-12-01T10:00:00-05:00');

afterAll(async () => {
  await pool.end();
});

async function enTransaccion(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

async function crearUsuario(client, n, rol) {
  const res = await client.query(
    `INSERT INTO usuarios
       (tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
        correo, contrasena_hash, rol, vinculo)
     VALUES ('CC', $1, 'Usuario de prueba', '1990-01-01',
             $2, 'hash-de-prueba', $3, 'trabajador')
     RETURNING id`,
    [`9970000${n}`, `cancelar-cita-${n}@example.test`, rol]
  );
  return res.rows[0].id;
}

async function crearProfesional(client, n) {
  const usuarioId = await crearUsuario(client, n, 'profesional');
  const profesional = await profesionalesRepository.crear(client, {
    usuario_id: usuarioId,
    especialidad: 'psicologia',
  });
  return profesional.id;
}

function cancelarConAhora(client, datos) {
  return cancelarCita(client, datos, AHORA);
}

function agendarConAhora(client, datos) {
  return agendarCita(client, datos, AHORA);
}

describe('cancelarCita con repositorios reales', () => {
  test('cancela una cita y agendarCita puede usar de nuevo su horario', async () => {
    await enTransaccion(async (client) => {
      const pacienteId = await crearUsuario(client, 1, 'paciente');
      const profesionalId = await crearProfesional(client, 2);
      const administradorId = await crearUsuario(client, 3, 'administrador');
      const citaOriginal = await citasRepository.crear(client, {
        paciente_id: pacienteId,
        profesional_id: profesionalId,
        inicio: '2026-12-07T10:00:00-05:00',
        fin: '2026-12-07T11:00:00-05:00',
        motivo: 'Cita de prueba',
        origen: 'administrativa',
        creada_por_id: administradorId,
      });

      const resultadoCancelacion = await cancelarConAhora(client, {
        citaId: citaOriginal.id,
        ejecutorId: administradorId,
        motivo: '  Solicitud de cancelación  ',
      });
      expect(resultadoCancelacion).toMatchObject({
        validar: true,
        cita: {
          id: citaOriginal.id,
          estado: 'cancelada',
          motivo_cancelacion: 'Solicitud de cancelación',
        },
      });

      const resultadoAgendamiento = await agendarConAhora(client, {
        titularId: pacienteId,
        ejecutorId: pacienteId,
        origen: 'autogestion',
        profesionalId,
        inicio: '2026-12-07T10:00:00-05:00',
        motivo: 'Nueva cita de prueba',
      });
      expect(resultadoAgendamiento).toMatchObject({
        validar: true,
        cita: { estado: 'activa' },
      });
      expect(String(resultadoAgendamiento.cita.id)).not.toBe(String(citaOriginal.id));
      await expect(citasRepository.buscarPorId(client, citaOriginal.id)).resolves.toMatchObject({
        estado: 'cancelada',
      });
    });
  });
});
