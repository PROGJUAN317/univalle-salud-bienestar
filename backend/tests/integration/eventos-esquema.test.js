/* Pruebas del esquema de eventos (migración 004).
   Cada prueba usa una transacción que se revierte al terminar.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const { Pool } = require('pg');
const { env } = require('../../src/config/env');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de esquema.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('Esquema de eventos (migración 004)', () => {
  let pool;
  let client;
  let creadorId;

  async function crearUsuario() {
    const { rows } = await client.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        'CC',
        '1112223334',
        'Admin Prueba',
        '1990-01-01',
        'admin.prueba@correounivalle.edu.co',
        '$2a$10$hashDePruebaNoEsUnaClaveReal',
        'administrador',
        'trabajador',
      ]
    );
    return rows[0].id;
  }

  async function insertar(datos = {}) {
    const fila = {
      nombre: 'Taller de prueba',
      descripcion: 'Evento ficticio',
      fecha_hora: '2099-01-01T10:00:00-05:00',
      cupos: 20,
      creado_por_id: creadorId,
      ...datos,
    };
    const columnas = Object.keys(fila);
    const marcas = columnas.map((_, i) => `$${i + 1}`);
    return client.query(
      `INSERT INTO eventos (${columnas.join(', ')}) VALUES (${marcas.join(', ')}) RETURNING *`,
      columnas.map((columna) => fila[columna])
    );
  }

  // Devuelve también la restricción para comprobar que falló la regla esperada.
  async function errorAlInsertar(datos) {
    await client.query('SAVEPOINT intento');
    try {
      await insertar(datos);
      await client.query('RELEASE SAVEPOINT intento');
      return null;
    } catch (err) {
      await client.query('ROLLBACK TO SAVEPOINT intento');
      await client.query('RELEASE SAVEPOINT intento');
      return { code: err.code, constraint: err.constraint };
    }
  }

  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  }, 30000);

  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    client = await pool.connect();
    await client.query('BEGIN');
    creadorId = await crearUsuario();
  }, 30000);

  afterEach(async () => {
    await client.query('ROLLBACK');
    client.release();
  });

  describe('cupos', () => {
    test('acepta un solo cupo (límite)', async () => {
      const { rows } = await insertar({ cupos: 1 });
      expect(rows[0].cupos).toBe(1);
    });

    test.each([0, -1])('rechaza %i cupos', async (cupos) => {
      expect(await errorAlInsertar({ cupos })).toEqual({
        code: '23514',
        constraint: 'eventos_cupos_positivos',
      });
    });
  });

  describe('estado', () => {
    test('queda en activo si no se indica', async () => {
      const { rows } = await insertar();
      expect(rows[0].estado).toBe('activo');
    });

    test('acepta cancelado', async () => {
      const { rows } = await insertar({ estado: 'cancelado' });
      expect(rows[0].estado).toBe('cancelado');
    });

    test('rechaza un estado no definido', async () => {
      expect(await errorAlInsertar({ estado: 'pospuesto' })).toEqual({
        code: '23514',
        constraint: 'eventos_estado_valido',
      });
    });
  });

  test.each([
    ['vacío', ''],
    ['solo con espacios', '   '],
  ])('rechaza un nombre %s', async (_caso, nombre) => {
    expect(await errorAlInsertar({ nombre })).toEqual({
      code: '23514',
      constraint: 'eventos_nombre_no_vacio',
    });
  });

  test('acepta un evento sin descripción', async () => {
    const { rows } = await insertar({ descripcion: null });
    expect(rows[0].descripcion).toBeNull();
  });

  test('rechaza un creador que no existe', async () => {
    const error = await errorAlInsertar({ creado_por_id: -1 });
    expect(error).toMatchObject({ code: '23503' });
  });

  test('acepta un evento con fecha pasada', async () => {
    const { rows } = await insertar({ fecha_hora: '2020-01-01T10:00:00-05:00' });
    expect(rows[0].fecha_hora).toEqual(new Date('2020-01-01T15:00:00Z'));
  });
});
