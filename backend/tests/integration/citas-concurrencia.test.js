const crypto = require('crypto');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});

// Inserciones simultáneas que chocan pueden producir un deadlock en vez de una violación de exclusión.
const CODIGOS_CONFLICTO_HORARIO = ['23P01', '40P01'];

jest.setTimeout(30000);

const identificador = `${Date.now().toString(36).slice(-7)}${crypto.randomBytes(4).toString('hex')}`;
let pacienteId;
const usuarioIds = [];
const profesionalIds = [];

async function crearUsuario(client, rol, sufijo) {
  const res = await client.query(
    `INSERT INTO usuarios
       (tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
        correo, contrasena_hash, rol, vinculo)
     VALUES ('CC', $1, 'Usuario de prueba', '1990-01-01',
             $2, 'hash-de-prueba', $3, 'trabajador')
     RETURNING id`,
    [`conc${identificador}${usuarioIds.length + 1}`, `conc.${sufijo}.${identificador}@example.test`, rol]
  );
  const id = res.rows[0].id;
  usuarioIds.push(id);
  return id;
}

async function crearProfesional(client, sufijo) {
  const usuarioId = await crearUsuario(client, 'profesional', sufijo);
  const res = await client.query(
    `INSERT INTO profesionales (usuario_id, especialidad)
     VALUES ($1, 'psicologia')
     RETURNING id`,
    [usuarioId]
  );
  const id = res.rows[0].id;
  profesionalIds.push(id);
  return id;
}

beforeAll(async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    pacienteId = await crearUsuario(client, 'paciente', 'paciente');
    await crearProfesional(client, 'profesionala');
    await crearProfesional(client, 'profesionalb');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

async function insertarCita(profesionalId, inicio, fin) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query(
      `INSERT INTO citas
         (paciente_id, profesional_id, inicio, fin, origen, creada_por_id)
       VALUES ($1, $2, $3, $4, 'autogestion', $1)
       RETURNING id`,
      [pacienteId, profesionalId, inicio, fin]
    );
    await client.query('COMMIT');
    return res.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function contarCitas(profesionales, inicio, fin) {
  const res = await pool.query(
    `SELECT count(*)::int AS cantidad
     FROM citas
     WHERE profesional_id = ANY($1::bigint[])
       AND estado = 'activa'
       AND inicio >= $2::timestamptz
       AND inicio < $3::timestamptz`,
    [profesionales, inicio, fin]
  );
  return res.rows[0].cantidad;
}

async function esperarBloqueo(applicationName) {
  const limite = Date.now() + 2000;
  while (Date.now() < limite) {
    const { rows } = await pool.query(
      `SELECT pid
       FROM pg_stat_activity
       WHERE application_name = $1
         AND wait_event_type = 'Lock'
       LIMIT 1`,
      [applicationName]
    );
    if (rows.length > 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('La conexión de prueba no quedó bloqueada dentro de 2 segundos.');
}

function verificarResultados(
  resultados,
  exitosEsperados,
  conflictosEsperados,
  codigosConflicto = CODIGOS_CONFLICTO_HORARIO
) {
  const exitos = resultados.filter((resultado) => resultado.status === 'fulfilled');
  const conflictos = resultados.filter((resultado) => resultado.status === 'rejected');

  expect(exitos).toHaveLength(exitosEsperados);
  expect(conflictos).toHaveLength(conflictosEsperados);
  conflictos.forEach((resultado) => {
    expect(codigosConflicto).toContain(resultado.reason.code);
  });
}

afterAll(async () => {
  try {
    if (usuarioIds.length > 0) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        if (profesionalIds.length > 0) {
          await client.query(
            'DELETE FROM citas WHERE profesional_id = ANY($1::bigint[])',
            [profesionalIds]
          );
          await client.query(
            'DELETE FROM profesionales WHERE id = ANY($1::bigint[])',
            [profesionalIds]
          );
        }
        await client.query(
          'DELETE FROM usuarios WHERE id = ANY($1::bigint[])',
          [usuarioIds]
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
});

describe('concurrencia de citas', () => {
  test('solo permite una reserva simultánea del mismo horario', async () => {
    const inicio = '2026-12-07T10:00:00-05:00';
    const fin = '2026-12-07T11:00:00-05:00';
    const resultados = await Promise.allSettled([
      insertarCita(profesionalIds[0], inicio, fin),
      insertarCita(profesionalIds[0], inicio, fin),
    ]);

    verificarResultados(resultados, 1, 1);
    await expect(contarCitas([profesionalIds[0]], inicio, fin)).resolves.toBe(1);
  });

  test('solo permite una de cinco reservas simultáneas del mismo horario', async () => {
    const inicio = '2026-12-07T13:00:00-05:00';
    const fin = '2026-12-07T14:00:00-05:00';
    const intentos = Array.from(
      { length: 5 },
      () => insertarCita(profesionalIds[0], inicio, fin)
    );
    const resultados = await Promise.allSettled(intentos);

    verificarResultados(resultados, 1, 4);
    await expect(contarCitas([profesionalIds[0]], inicio, fin)).resolves.toBe(1);
  });

  test('rechaza con 23P01 cuando una inserción espera a que se confirme la otra', async () => {
    const inicio = '2026-12-08T13:00:00-05:00';
    const fin = '2026-12-08T14:00:00-05:00';
    const applicationName = `citas-concurrencia-${identificador}`;
    let clientA;
    let clientB;
    let resultadoInsercionB;

    try {
      clientA = await pool.connect();
      clientB = await pool.connect();
      await clientB.query(
        'SELECT set_config($1, $2, false)',
        ['application_name', applicationName]
      );

      await clientA.query('BEGIN');
      await clientA.query(
        `INSERT INTO citas
           (paciente_id, profesional_id, inicio, fin, origen, creada_por_id)
         VALUES ($1, $2, $3, $4, 'autogestion', $1)`,
        [pacienteId, profesionalIds[0], inicio, fin]
      );

      // Adjuntar el manejador de rechazo antes de esperar el bloqueo de la segunda inserción.
      resultadoInsercionB = clientB.query(
        `INSERT INTO citas
           (paciente_id, profesional_id, inicio, fin, origen, creada_por_id)
         VALUES ($1, $2, $3, $4, 'autogestion', $1)`,
        [pacienteId, profesionalIds[0], inicio, fin]
      ).then(
        () => ({ status: 'fulfilled' }),
        (error) => ({ status: 'rejected', error })
      );

      await esperarBloqueo(applicationName);
      await clientA.query('COMMIT');

      const resultado = await resultadoInsercionB;
      expect(resultado).toMatchObject({
        status: 'rejected',
        error: { code: '23P01' },
      });
      await expect(contarCitas([profesionalIds[0]], inicio, fin)).resolves.toBe(1);
    } finally {
      try {
        if (clientA) {
          await clientA.query('ROLLBACK');
        }
      } finally {
        try {
          if (resultadoInsercionB) {
            await resultadoInsercionB;
          }
        } finally {
          try {
            if (clientB) {
              await clientB.query('ROLLBACK');
            }
            await pool.query(
              `DELETE FROM citas
               WHERE profesional_id = $1 AND inicio = $2::timestamptz`,
              [profesionalIds[0], inicio]
            );
          } finally {
            try {
              if (clientB) {
                clientB.release();
              }
            } finally {
              if (clientA) {
                clientA.release();
              }
            }
          }
        }
      }
    }
  });

  test('permite reservas simultáneas en horas pegadas para el mismo profesional', async () => {
    const inicio = '2026-12-07T15:00:00-05:00';
    const medio = '2026-12-07T16:00:00-05:00';
    const fin = '2026-12-07T17:00:00-05:00';
    const resultados = await Promise.allSettled([
      insertarCita(profesionalIds[0], inicio, medio),
      insertarCita(profesionalIds[0], medio, fin),
    ]);

    verificarResultados(resultados, 2, 0);
    await expect(contarCitas([profesionalIds[0]], inicio, fin)).resolves.toBe(2);
  });

  test('permite el mismo horario simultáneo para profesionales distintos', async () => {
    const inicio = '2026-12-08T10:00:00-05:00';
    const fin = '2026-12-08T11:00:00-05:00';
    const resultados = await Promise.allSettled([
      insertarCita(profesionalIds[0], inicio, fin),
      insertarCita(profesionalIds[1], inicio, fin),
    ]);

    verificarResultados(resultados, 2, 0);
    await expect(contarCitas(profesionalIds, inicio, fin)).resolves.toBe(2);
  });
});
