const path = require('path');
const { Pool } = require('pg');
const profesionales = require('../../src/repositories/profesionales');
const citas = require('../../src/repositories/citas');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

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
    [`9970000${n}`, `profesionales-citas-${n}@example.test`, rol]
  );
  return res.rows[0].id;
}

async function crearPaciente(client, n) {
  return crearUsuario(client, n, 'paciente');
}

async function crearProfesional(client, n) {
  const usuarioId = await crearUsuario(client, n, 'profesional');
  const profesional = await profesionales.crear(client, {
    usuario_id: usuarioId,
    especialidad: 'psicologia',
  });
  return { usuarioId, profesional };
}

async function crearCita(client, pacienteId, profesionalId, inicio, fin) {
  return citas.crear(client, {
    paciente_id: pacienteId,
    profesional_id: profesionalId,
    inicio,
    fin,
    origen: 'autogestion',
    creada_por_id: pacienteId,
  });
}

describe('repositorios de profesionales y citas', () => {
  test('buscarPorId encuentra profesionales activos e inactivos y devuelve null si no existe', async () => {
    await enTransaccion(async (client) => {
      const { usuarioId, profesional } = await crearProfesional(client, 1);
      const encontrado = await profesionales.buscarPorId(client, profesional.id);

      expect(encontrado).toEqual({
        id: profesional.id,
        usuario_id: usuarioId,
        especialidad: 'psicologia',
        activo: true,
      });
      await expect(profesionales.buscarPorId(client, '0')).resolves.toBeNull();

      await client.query(
        'UPDATE profesionales SET activo = FALSE WHERE id = $1',
        [profesional.id]
      );
      await expect(profesionales.buscarPorId(client, profesional.id)).resolves.toMatchObject({
        id: profesional.id,
        activo: false,
      });
    });
  });

  test('lista solo las citas activas solapadas del profesional y devuelve lista vacía si no hay', async () => {
    await enTransaccion(async (client) => {
      const pacienteId = await crearPaciente(client, 10);
      const { profesional: profesionalA } = await crearProfesional(client, 11);
      const { profesional: profesionalB } = await crearProfesional(client, 12);
      const cancelada = await crearCita(
        client,
        pacienteId,
        profesionalA.id,
        '2026-12-07T10:00:00-05:00',
        '2026-12-07T11:00:00-05:00'
      );
      await client.query(
        `UPDATE citas
         SET estado = 'cancelada',
             cancelada_por_id = $1,
             cancelada_en = $2,
             motivo_cancelacion = $3
         WHERE id = $4`,
        [
          pacienteId,
          '2026-12-06T09:00:00-05:00',
          'Solicitud de prueba',
          cancelada.id,
        ]
      );
      const citaBorde = await crearCita(
        client,
        pacienteId,
        profesionalA.id,
        '2026-12-07T11:00:00-05:00',
        '2026-12-07T12:00:00-05:00'
      );
      const solapada = await crearCita(
        client,
        pacienteId,
        profesionalA.id,
        '2026-12-07T10:00:00-05:00',
        '2026-12-07T11:00:00-05:00'
      );
      await crearCita(
        client,
        pacienteId,
        profesionalB.id,
        '2026-12-07T10:00:00-05:00',
        '2026-12-07T11:00:00-05:00'
      );

      const resultado = await citas.listarActivasDelProfesional(
        client,
        profesionalA.id,
        '2026-12-07T10:00:00-05:00',
        '2026-12-07T11:00:00-05:00'
      );

      expect(resultado).toEqual([
        {
          id: solapada.id,
          profesional_id: profesionalA.id,
          inicio: new Date('2026-12-07T10:00:00-05:00'),
          fin: new Date('2026-12-07T11:00:00-05:00'),
          estado: 'activa',
        },
      ]);
      const ordenadas = await citas.listarActivasDelProfesional(
        client,
        profesionalA.id,
        '2026-12-07T10:00:00-05:00',
        '2026-12-07T12:00:00-05:00'
      );
      expect(ordenadas.map((cita) => cita.id)).toEqual([solapada.id, citaBorde.id]);
      await expect(citas.listarActivasDelProfesional(
        client,
        profesionalA.id,
        '2026-12-07T12:00:00-05:00',
        '2026-12-07T13:00:00-05:00'
      )).resolves.toEqual([]);
    });
  });
});
