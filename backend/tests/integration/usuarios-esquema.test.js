/* Pruebas del esquema de usuarios (migración 001).
   Cada prueba usa una transacción que se revierte al terminar.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const { Pool } = require('pg');
const { env } = require('../../src/config/env');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de esquema.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('Esquema de usuarios (migración 001)', () => {
  let pool;
  let client;

  const valido = {
    tipo_documento: 'CC',
    numero_documento: '1112223334',
    nombre_completo: 'Ana Prueba',
    fecha_nacimiento: '1990-01-01',
    correo: 'ana.prueba@correounivalle.edu.co',
    contrasena_hash: '$2a$10$hashDePruebaNoEsUnaClaveReal',
    vinculo: 'estudiante',
  };

  async function insertar(datos = {}) {
    const fila = { ...valido, ...datos };
    const columnas = Object.keys(fila);
    const marcas = columnas.map((_, i) => `$${i + 1}`);
    return client.query(
      `INSERT INTO usuarios (${columnas.join(', ')}) VALUES (${marcas.join(', ')}) RETURNING *`,
      columnas.map((columna) => fila[columna])
    );
  }

  async function codigoDeError(datos) {
    await client.query('SAVEPOINT intento');
    try {
      await insertar(datos);
      await client.query('RELEASE SAVEPOINT intento');
      return null;
    } catch (err) {
      await client.query('ROLLBACK TO SAVEPOINT intento');
      await client.query('RELEASE SAVEPOINT intento');
      return err.code;
    }
  }

  async function fechaBogota(diasDesdeHoy) {
    const { rows } = await client.query(
      "SELECT ((now() AT TIME ZONE 'America/Bogota')::date + $1::integer)::text AS fecha",
      [diasDesdeHoy]
    );
    return rows[0].fecha;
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
  }, 30000);

  afterEach(async () => {
    await client.query('ROLLBACK');
    client.release();
  });

  test('aplica los defaults de rol, cuenta y cambio de contraseña', async () => {
    const { rows } = await insertar();
    expect(rows[0]).toMatchObject({
      rol: 'paciente',
      activo: true,
      debe_cambiar_contrasena: false,
      vinculo: 'estudiante',
    });
    expect(rows[0].id).toBeDefined();
  });

  test('acepta los tres roles definidos', async () => {
    const roles = [
      { rol: 'paciente', vinculo: 'estudiante' },
      { rol: 'profesional', vinculo: 'trabajador' },
      { rol: 'administrador', vinculo: 'trabajador' },
    ];
    for (const [i, datos] of roles.entries()) {
      const { rows } = await insertar({
        ...datos,
        numero_documento: `99900${i}1234`,
        correo: `u${i}@correounivalle.edu.co`,
      });
      expect(rows[0]).toMatchObject(datos);
    }
  });

  test('rechaza un rol que no existe', async () => {
    expect(await codigoDeError({ rol: 'superusuario' })).toBe('23514');
  });

  test('rechaza un tipo de documento que no existe', async () => {
    expect(await codigoDeError({ tipo_documento: 'XX' })).toBe('23514');
  });

  test('rechaza un número de documento con formato inválido', async () => {
    expect(await codigoDeError({ numero_documento: '123' })).toBe('23514');
    expect(await codigoDeError({ numero_documento: '12 345 678' })).toBe('23514');
  });

  test('acepta un número de documento en el límite mínimo', async () => {
    const { rows } = await insertar({ numero_documento: '1234' });
    expect(rows).toHaveLength(1);
  });

  test('rechaza el mismo tipo y número de documento dos veces', async () => {
    await insertar();
    expect(await codigoDeError({ correo: 'otra@correounivalle.edu.co' })).toBe('23505');
  });

  test('permite el mismo número con otro tipo de documento', async () => {
    await insertar();
    const { rows } = await insertar({
      tipo_documento: 'CE',
      correo: 'otra@correounivalle.edu.co',
    });
    expect(rows).toHaveLength(1);
  });

  test('rechaza un correo repetido aunque cambien las mayúsculas', async () => {
    await insertar();
    expect(
      await codigoDeError({
        numero_documento: '5556667778',
        correo: 'ANA.PRUEBA@CorreoUnivalle.edu.co',
      })
    ).toBe('23505');
  });

  test('rechaza un correo sin forma de correo', async () => {
    expect(await codigoDeError({ correo: 'sin-arroba' })).toBe('23514');
  });

  test('rechaza un nombre vacío o de solo espacios', async () => {
    expect(await codigoDeError({ nombre_completo: '   ' })).toBe('23514');
  });

  describe('vínculo', () => {
    test('acepta los vínculos permitidos', async () => {
      for (const [i, vinculo] of ['estudiante', 'trabajador'].entries()) {
        const { rows } = await insertar({
          vinculo,
          numero_documento: `22233344${i}`,
          correo: `vinculo${i}@correounivalle.edu.co`,
        });
        expect(rows[0].vinculo).toBe(vinculo);
      }
    });

    test('rechaza el vínculo docente', async () => {
      expect(await codigoDeError({ vinculo: 'docente' })).toBe('23514');
    });

    test('rechaza el vínculo nulo por ser obligatorio', async () => {
      expect(await codigoDeError({ vinculo: null })).toBe('23502');
    });

    test('rechaza el vínculo vacío', async () => {
      expect(await codigoDeError({ vinculo: '' })).toBe('23514');
    });
  });

  describe('fecha de nacimiento', () => {
    test('acepta una fecha válida anterior a hoy', async () => {
      const { rows } = await insertar({ fecha_nacimiento: '1995-06-15' });
      expect(rows).toHaveLength(1);
    });

    test('acepta hoy como fecha límite en America/Bogota', async () => {
      const { rows } = await insertar({ fecha_nacimiento: await fechaBogota(0) });
      expect(rows).toHaveLength(1);
    });

    test('rechaza una fecha futura en America/Bogota', async () => {
      const mañana = await fechaBogota(1);
      expect(await codigoDeError({ fecha_nacimiento: mañana })).toBe('23514');
    });

    test('rechaza una fecha nula', async () => {
      expect(await codigoDeError({ fecha_nacimiento: null })).toBe('23502');
    });
  });

  describe('cambio de contraseña', () => {
    test('acepta el valor true cuando se indica explícitamente', async () => {
      const { rows } = await insertar({ debe_cambiar_contrasena: true });
      expect(rows[0].debe_cambiar_contrasena).toBe(true);
    });

    test('rechaza un valor nulo', async () => {
      expect(await codigoDeError({ debe_cambiar_contrasena: null })).toBe('23502');
    });
  });

  test('acepta un administrador con vínculo trabajador', async () => {
    const { rows } = await insertar({ rol: 'administrador', vinculo: 'trabajador' });
    expect(rows[0]).toMatchObject({ rol: 'administrador', vinculo: 'trabajador' });
  });

  test('exige contraseña en forma de hash', async () => {
    expect(await codigoDeError({ contrasena_hash: null })).toBe('23502');
  });
});
