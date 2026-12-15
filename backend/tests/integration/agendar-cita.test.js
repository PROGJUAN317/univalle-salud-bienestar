const path = require('path');
const { Pool } = require('pg');
const citasRepository = require('../../src/repositories/citas');
const profesionalesRepository = require('../../src/repositories/profesionales');
const { agendarCita } = require('../../src/services/agendar-cita');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const AHORA = new Date('2026-12-01T10:00:00-05:00');

afterAll(async () => {
  await pool.end();
});

afterEach(() => {
  jest.restoreAllMocks();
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
    [`9960000${n}`, `agendar-cita-${n}@example.test`, rol]
  );
  return res.rows[0].id;
}

async function crearPaciente(client, n) {
  return crearUsuario(client, n, 'paciente');
}

async function crearProfesional(client, n) {
  const usuarioId = await crearUsuario(client, n, 'profesional');
  const profesional = await profesionalesRepository.crear(client, {
    usuario_id: usuarioId,
    especialidad: 'psicologia',
  });
  return profesional.id;
}

function solicitud(pacienteId, profesionalId) {
  return {
    titularId: pacienteId,
    ejecutorId: pacienteId,
    origen: 'autogestion',
    profesionalId,
    inicio: '2026-12-07T10:00:00-05:00',
    motivo: 'Cita de prueba',
  };
}

function agendarConAhora(client, datos) {
  return agendarCita(client, datos, AHORA);
}

describe('agendarCita con repositorios reales', () => {
  test('agenda una cita y buscarPorId la encuentra', async () => {
    await enTransaccion(async (client) => {
      const pacienteId = await crearPaciente(client, 1);
      const profesionalId = await crearProfesional(client, 2);

      const resultado = await agendarConAhora(client, solicitud(pacienteId, profesionalId));
      expect(resultado.validar).toBe(true);
      expect(resultado.cita.id).toEqual(expect.any(String));

      const encontrada = await citasRepository.buscarPorId(client, resultado.cita.id);
      expect(encontrada).toEqual(resultado.cita);
      expect(encontrada.estado).toBe('activa');
      expect(encontrada.paciente_id).toBe(pacienteId);
      expect(encontrada.profesional_id).toBe(profesionalId);
    });
  });

  test('rechaza el segundo agendamiento del mismo horario en la comprobación previa', async () => {
    await enTransaccion(async (client) => {
      const pacienteId = await crearPaciente(client, 10);
      const profesionalId = await crearProfesional(client, 11);
      const datos = solicitud(pacienteId, profesionalId);

      await expect(agendarConAhora(client, datos)).resolves.toMatchObject({ validar: true });
      await expect(agendarConAhora(client, datos)).resolves.toEqual({
        validar: false,
        mensaje: 'El profesional ya tiene una cita en ese horario. Elige otro horario.',
        codigo: 'CONFLICTO_HORARIO',
      });
    });
  });

  test('la restricción de la base rechaza la carrera si la comprobación previa no ve citas', async () => {
    await enTransaccion(async (client) => {
      const pacienteId = await crearPaciente(client, 20);
      const profesionalId = await crearProfesional(client, 21);
      const datos = solicitud(pacienteId, profesionalId);
      await citasRepository.crear(client, {
        paciente_id: pacienteId,
        profesional_id: profesionalId,
        inicio: datos.inicio,
        fin: '2026-12-07T11:00:00-05:00',
        motivo: datos.motivo,
        origen: datos.origen,
        creada_por_id: datos.ejecutorId,
      });
      jest.spyOn(citasRepository, 'listarActivasDelProfesional').mockResolvedValue([]);

      // Tras el error de exclusión la transacción queda abortada; no se consulta de nuevo antes del ROLLBACK.
      await expect(agendarConAhora(client, datos)).resolves.toEqual({
        validar: false,
        mensaje: 'El profesional ya tiene una cita en ese horario. Elige otro horario.',
        codigo: 'CONFLICTO_HORARIO',
      });
    });
  });
});
