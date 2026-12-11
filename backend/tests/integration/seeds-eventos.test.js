/* Prueba de los datos de ejemplo de eventos (db/seeds/002_eventos_demo.sql) con la base real.
   Corre los seeds dentro de una transacción que se revierte al final, así que no deja datos.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { env } = require('../../src/config/env');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de los datos de ejemplo.');
}
const describeConBase = hayBase ? describe : describe.skip;

jest.setTimeout(30000);

const leerSeed = (nombre) => fs.readFileSync(path.resolve(__dirname, '../../../db/seeds', nombre), 'utf8');
const NOMBRES = ['Taller de manejo del estrés', 'Jornada de pausas activas', 'Charla de alimentación saludable'];

describeConBase('Datos de ejemplo de eventos', () => {
  let pool;
  let client;

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl });
    client = await pool.connect();
    await client.query('BEGIN');
    // Dos veces cada uno: la segunda no debe duplicar nada.
    for (let vez = 0; vez < 2; vez += 1) {
      await client.query(leerSeed('001_usuarios_demo.sql'));
      await client.query(leerSeed('002_eventos_demo.sql'));
    }
  });

  afterAll(async () => {
    if (client) {
      await client.query('ROLLBACK');
      client.release();
    }
    if (pool) await pool.end();
  });

  async function eventosDemo() {
    const { rows } = await client.query(
      `SELECT e.nombre, e.estado, e.cupos, e.fecha_hora > now() AS futuro,
              COUNT(i.id) FILTER (WHERE i.estado = 'activa')::int AS activas,
              COUNT(i.id) FILTER (WHERE i.estado = 'cancelada')::int AS canceladas
       FROM eventos e
       LEFT JOIN inscripciones i ON i.evento_id = e.id
       WHERE e.nombre = ANY($1)
       GROUP BY e.id
       ORDER BY e.nombre`,
      [NOMBRES]
    );
    return Object.fromEntries(rows.map(({ nombre, ...resto }) => [nombre, resto]));
  }

  test('crea los tres eventos una sola vez, aunque se ejecute dos veces', async () => {
    const eventos = await eventosDemo();
    expect(Object.keys(eventos).sort()).toEqual([...NOMBRES].sort());
  });

  test('uno futuro con cupos, uno casi lleno y uno cancelado', async () => {
    const eventos = await eventosDemo();
    expect(eventos['Taller de manejo del estrés']).toEqual({ estado: 'activo', cupos: 20, futuro: true, activas: 1, canceladas: 1 });
    expect(eventos['Jornada de pausas activas']).toEqual({ estado: 'activo', cupos: 3, futuro: true, activas: 2, canceladas: 0 });
    expect(eventos['Charla de alimentación saludable']).toMatchObject({ estado: 'cancelado', activas: 1, canceladas: 0 });
  });

  test('las inscripciones administrativas quedan a nombre del administrador demo', async () => {
    const { rows } = await client.query(
      `SELECT u.correo AS inscrita_por
       FROM inscripciones i
       JOIN eventos e ON e.id = i.evento_id
       JOIN usuarios u ON u.id = i.inscrita_por_id
       WHERE e.nombre = ANY($1) AND i.origen = 'administrativa'`,
      [NOMBRES]
    );
    expect(rows).toEqual([{ inscrita_por: 'admin.demo@correounivalle.edu.co' }]);
  });
});
