/* Pruebas del esquema de la tabla usuarios (migración 001).
   Cada prueba corre dentro de una transacción que se deshace (ROLLBACK):
   no deja datos en la base. Requiere haber ejecutado `npm run migrate`. */
const { Pool } = require('pg');
const { env } = require('../../src/config/env');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL: las pruebas de esquema no se pueden omitir.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('Esquema de usuarios (migración 001)', () => {
  let pool;
  let client;

  const valido = {
    tipo_documento: 'CC',
    numero_documento: '1112223334',
    nombre_completo: 'Ana Prueba',
    correo: 'ana.prueba@correounivalle.edu.co',
    contrasena_hash: '$2a$10$hashDePruebaNoEsUnaClaveReal',
  };

  async function insertar(datos) {
    const d = { ...valido, ...datos };
    const columnas = Object.keys(d);
    const marcas = columnas.map((_, i) => `$${i + 1}`);
    return client.query(
      `INSERT INTO usuarios (${columnas.join(', ')}) VALUES (${marcas.join(', ')}) RETURNING *`,
      columnas.map((c) => d[c])
    );
  }

  // Ejecuta una inserción que debe fallar y devuelve el código de error de Postgres.
  // Se usa un SAVEPOINT para poder seguir usando la transacción después del error.
  async function codigoDeError(datos) {
    await client.query('SAVEPOINT intento');
    try {
      await insertar(datos);
      return null;
    } catch (err) {
      await client.query('ROLLBACK TO SAVEPOINT intento');
      return err.code;
    }
  }

  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  }, 30000);
  afterAll(async () => { await pool.end(); });
  beforeEach(async () => {
    client = await pool.connect();
    await client.query('BEGIN');
  }, 30000);
  afterEach(async () => {
    await client.query('ROLLBACK');
    client.release();
  });

  test('guarda un usuario válido con rol paciente por defecto y cuenta activa', async () => {
    const { rows } = await insertar({ vinculo: 'estudiante' });
    expect(rows[0]).toMatchObject({ rol: 'paciente', activo: true, vinculo: 'estudiante' });
    expect(rows[0].id).toBeDefined();
  });

  test('acepta los tres roles definidos', async () => {
    const roles = ['paciente', 'profesional', 'administrador'];
    for (const [i, rol] of roles.entries()) {
      const { rows } = await insertar({ rol, numero_documento: `99900${i}1234`, correo: `u${i}@correounivalle.edu.co` });
      expect(rows[0].rol).toBe(rol);
    }
  });

  test('rechaza un rol que no existe', async () => {
    expect(await codigoDeError({ rol: 'superusuario' })).toBe('23514'); // check_violation
  });

  test('rechaza un tipo de documento que no existe', async () => {
    expect(await codigoDeError({ tipo_documento: 'XX' })).toBe('23514');
  });

  test('rechaza un número de documento con formato inválido (caso límite: 3 caracteres)', async () => {
    expect(await codigoDeError({ numero_documento: '123' })).toBe('23514');
    expect(await codigoDeError({ numero_documento: '12 345 678' })).toBe('23514');
  });

  test('acepta un número de documento en el límite mínimo (4 caracteres)', async () => {
    const { rows } = await insertar({ numero_documento: '1234' });
    expect(rows).toHaveLength(1);
  });

  test('rechaza el mismo tipo y número de documento dos veces', async () => {
    await insertar({});
    expect(await codigoDeError({ correo: 'otra@correounivalle.edu.co' })).toBe('23505'); // unique_violation
  });

  test('permite el mismo número con otro tipo de documento', async () => {
    await insertar({});
    const { rows } = await insertar({ tipo_documento: 'CE', correo: 'otra@correounivalle.edu.co' });
    expect(rows).toHaveLength(1);
  });

  test('rechaza un correo repetido aunque cambien las mayúsculas', async () => {
    await insertar({});
    expect(await codigoDeError({ numero_documento: '5556667778', correo: 'ANA.PRUEBA@CorreoUnivalle.edu.co' })).toBe('23505');
  });

  test('rechaza un correo sin forma de correo', async () => {
    expect(await codigoDeError({ correo: 'sin-arroba' })).toBe('23514');
  });

  test('rechaza un nombre vacío o de solo espacios', async () => {
    expect(await codigoDeError({ nombre_completo: '   ' })).toBe('23514');
  });

  test('rechaza un vínculo que no existe', async () => {
    expect(await codigoDeError({ vinculo: 'visitante' })).toBe('23514');
  });

  test('exige contraseña (hash): no admite nulo', async () => {
    expect(await codigoDeError({ contrasena_hash: null })).toBe('23502'); // not_null_violation
  });
});
