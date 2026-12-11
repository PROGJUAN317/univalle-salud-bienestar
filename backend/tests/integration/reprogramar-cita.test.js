const path = require('path');
const { Pool } = require('pg');
const citasRepository = require('../../src/repositories/citas');
const profesionalesRepository = require('../../src/repositories/profesionales');
const { reprogramarCita } = require('../../src/services/reprogramar-cita');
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
    [`9950000${n}`, `reprogramar-cita-${n}@example.test`, rol]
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

async function crearCita(client, profesionalId, pacienteId, creadaPorId, inicio, fin) {
  return citasRepository.crear(client, {
    paciente_id: pacienteId,
    profesional_id: profesionalId,
    inicio,
    fin,
    motivo: 'Cita de prueba',
    origen: 'administrativa',
    creada_por_id: creadaPorId,
  });
}

function reprogramarConAhora(client, datos) {
  return reprogramarCita(client, datos, AHORA);
}

describe('reprogramarCita con repositorios reales', () => {
  test('mueve la cita a una hora libre sin crear otra fila', async () => {
    await enTransaccion(async (client) => {
      const pacienteId = await crearUsuario(client, 1, 'paciente');
      const profesionalId = await crearProfesional(client, 2);
      const administradorId = await crearUsuario(client, 3, 'administrador');
      const citaOriginal = await crearCita(
        client,
        profesionalId,
        pacienteId,
        administradorId,
        '2026-12-07T10:00:00-05:00',
        '2026-12-07T11:00:00-05:00'
      );

      const resultado = await reprogramarConAhora(client, {
        citaId: citaOriginal.id,
        ejecutorId: pacienteId,
        ejecutorEsProfesional: false,
        nuevoInicio: '2026-12-07T12:00:00-05:00',
      });
      const cantidad = await client.query(
        'SELECT count(*)::int AS cantidad FROM citas WHERE profesional_id = $1',
        [profesionalId]
      );
      const citaEnHorarioAnterior = await crearCita(
        client,
        profesionalId,
        pacienteId,
        administradorId,
        '2026-12-07T10:00:00-05:00',
        '2026-12-07T11:00:00-05:00'
      );

      expect(resultado).toMatchObject({
        validar: true,
        cita: {
          id: citaOriginal.id,
          estado: 'activa',
          inicio: new Date('2026-12-07T12:00:00-05:00'),
          fin: new Date('2026-12-07T13:00:00-05:00'),
        },
        motivoReprogramacion: null,
      });
      expect(cantidad.rows[0].cantidad).toBe(1);
      expect(citaEnHorarioAnterior.estado).toBe('activa');
    });
  });

  test('rechaza mover una cita a la hora ocupada por otra', async () => {
    await enTransaccion(async (client) => {
      const pacienteId = await crearUsuario(client, 10, 'paciente');
      const otroPacienteId = await crearUsuario(client, 11, 'paciente');
      const profesionalId = await crearProfesional(client, 12);
      const administradorId = await crearUsuario(client, 13, 'administrador');
      const citaOcupada = await crearCita(
        client,
        profesionalId,
        pacienteId,
        administradorId,
        '2026-12-07T10:00:00-05:00',
        '2026-12-07T11:00:00-05:00'
      );
      const citaPorMover = await crearCita(
        client,
        profesionalId,
        otroPacienteId,
        administradorId,
        '2026-12-07T12:00:00-05:00',
        '2026-12-07T13:00:00-05:00'
      );

      await expect(reprogramarConAhora(client, {
        citaId: citaPorMover.id,
        ejecutorId: otroPacienteId,
        ejecutorEsProfesional: false,
        nuevoInicio: '2026-12-07T10:00:00-05:00',
      })).resolves.toEqual({
        validar: false,
        mensaje: 'El profesional ya tiene una cita en ese horario. Elige otro horario.',
        codigo: 'CONFLICTO_HORARIO',
      });
      await expect(citasRepository.buscarPorId(client, citaPorMover.id)).resolves.toMatchObject({
        inicio: new Date('2026-12-07T12:00:00-05:00'),
        fin: new Date('2026-12-07T13:00:00-05:00'),
      });
      expect(citaOcupada.estado).toBe('activa');
    });
  });

  test('acepta reprogramar al límite contiguo de otra cita', async () => {
    await enTransaccion(async (client) => {
      const pacienteId = await crearUsuario(client, 20, 'paciente');
      const otroPacienteId = await crearUsuario(client, 21, 'paciente');
      const profesionalId = await crearProfesional(client, 22);
      const administradorId = await crearUsuario(client, 23, 'administrador');
      await crearCita(
        client,
        profesionalId,
        pacienteId,
        administradorId,
        '2026-12-07T10:00:00-05:00',
        '2026-12-07T11:00:00-05:00'
      );
      const citaPorMover = await crearCita(
        client,
        profesionalId,
        otroPacienteId,
        administradorId,
        '2026-12-07T12:00:00-05:00',
        '2026-12-07T13:00:00-05:00'
      );

      const resultado = await reprogramarConAhora(client, {
        citaId: citaPorMover.id,
        ejecutorId: otroPacienteId,
        ejecutorEsProfesional: false,
        nuevoInicio: '2026-12-07T11:00:00-05:00',
      });

      expect(resultado).toMatchObject({
        validar: true,
        cita: {
          id: citaPorMover.id,
          inicio: new Date('2026-12-07T11:00:00-05:00'),
          fin: new Date('2026-12-07T12:00:00-05:00'),
        },
      });
    });
  });
});
