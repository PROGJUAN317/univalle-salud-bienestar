/* Prueba de los perfiles profesionales de ejemplo (db/seeds/003_profesionales_demo.sql) con la base real.
   Corre los seeds dentro de una transacción que se revierte al final, así que no deja datos.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { env } = require('../../src/config/env');
const { listarActivos } = require('../../src/repositories/profesionales');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de los datos de ejemplo.');
}
const describeConBase = hayBase ? describe : describe.skip;

jest.setTimeout(30000);

const DIR_SEEDS = path.resolve(__dirname, '../../../db/seeds');
const seeds = fs.readdirSync(DIR_SEEDS).filter((f) => f.endsWith('.sql')).sort();

describeConBase('Datos de ejemplo de profesionales', () => {
  let pool;
  let client;

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl });
    client = await pool.connect();
    await client.query('BEGIN');
    // Dos veces todos los seeds, en orden: la segunda no debe duplicar nada.
    for (let vez = 0; vez < 2; vez += 1) {
      for (const seed of seeds) {
        await client.query(fs.readFileSync(path.join(DIR_SEEDS, seed), 'utf8'));
      }
    }
  });

  afterAll(async () => {
    if (client) {
      await client.query('ROLLBACK');
      client.release();
    }
    if (pool) await pool.end();
  });

  test.each([
    ['psicologia', 'Laura Mendoza Demo'],
    ['odontologia', 'Andrés Rojas Demo'],
  ])('hay un profesional demo de %s disponible para agendar, una sola vez', async (especialidad, nombre) => {
    const activos = await listarActivos(client, especialidad);
    const demo = activos.filter((p) => p.nombre_completo === nombre);
    expect(demo).toEqual([{ id: expect.any(String), nombre_completo: nombre, especialidad }]);
  });
});
