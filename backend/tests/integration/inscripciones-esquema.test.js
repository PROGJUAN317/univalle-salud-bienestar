/* Pruebas del esquema de inscripciones (migración 005).
   Cada prueba usa una transacción que se revierte al terminar.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const { Pool } = require('pg');
const { env } = require('../../src/config/env');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de esquema.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('Esquema de inscripciones (migración 005)', () => {
  let pool;
  let client;
  let adminId;
  let anaId;
  let luisId;
  let eventoId;
  let otroEventoId;

  async function crearUsuario(numero, rol, vinculo) {
    const { rows } = await client.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', $1, 'Persona Prueba', '1990-01-01', $2, $3, $4, $5) RETURNING id`,
      [numero, `${numero}@correounivalle.edu.co`, '$2a$10$hashDePruebaNoEsUnaClaveReal', rol, vinculo]
    );
    return rows[0].id;
  }

  async function crearEvento(nombre) {
    const { rows } = await client.query(
      `INSERT INTO eventos (nombre, fecha_hora, cupos, creado_por_id)
       VALUES ($1, '2099-01-01T10:00:00-05:00', 20, $2) RETURNING id`,
      [nombre, adminId]
    );
    return rows[0].id;
  }

  async function insertar(datos = {}) {
    const fila = {
      evento_id: eventoId,
      usuario_id: anaId,
      origen: 'autogestion',
      inscrita_por_id: anaId,
      ...datos,
    };
    const columnas = Object.keys(fila);
    const marcas = columnas.map((_, i) => `$${i + 1}`);
    const { rows } = await client.query(
      `INSERT INTO inscripciones (${columnas.join(', ')}) VALUES (${marcas.join(', ')}) RETURNING *`,
      columnas.map((columna) => fila[columna])
    );
    return rows[0];
  }

  function cancelada(datos = {}) {
    return { estado: 'cancelada', cancelada_por_id: anaId, cancelada_en: new Date(), ...datos };
  }

  async function cancelar(id) {
    const { rows } = await client.query(
      `UPDATE inscripciones
       SET estado = 'cancelada', cancelada_por_id = $2, cancelada_en = now()
       WHERE id = $1 RETURNING *`,
      [id, anaId]
    );
    return rows[0];
  }

  // Devuelve también la restricción para comprobar que falló la regla esperada.
  async function errorAl(accion) {
    await client.query('SAVEPOINT intento');
    try {
      await accion();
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
    adminId = await crearUsuario('1112223334', 'administrador', 'trabajador');
    anaId = await crearUsuario('1112223335', 'paciente', 'estudiante');
    luisId = await crearUsuario('1112223336', 'paciente', 'estudiante');
    eventoId = await crearEvento('Taller de prueba');
    otroEventoId = await crearEvento('Otro taller de prueba');
  }, 30000);

  afterEach(async () => {
    await client.query('ROLLBACK');
    client.release();
  });

  test('queda activa y sin datos de cancelación por defecto', async () => {
    const fila = await insertar();
    expect(fila).toMatchObject({ estado: 'activa', cancelada_por_id: null, cancelada_en: null });
    expect(fila.creada_en).toBeInstanceOf(Date);
  });

  describe('una inscripción activa por persona y evento (regla 4)', () => {
    const duplicada = { code: '23505', constraint: 'inscripciones_activa_unica' };

    test('acepta a otra persona en el mismo evento', async () => {
      await insertar();
      expect(await errorAl(() => insertar({ usuario_id: luisId, inscrita_por_id: luisId }))).toBeNull();
    });

    test('acepta a la misma persona en otro evento', async () => {
      await insertar();
      expect(await errorAl(() => insertar({ evento_id: otroEventoId }))).toBeNull();
    });

    test('rechaza dos activas', async () => {
      await insertar();
      expect(await errorAl(() => insertar())).toEqual(duplicada);
    });

    test('rechaza dos activas aunque la segunda sea administrativa', async () => {
      await insertar();
      const accion = () => insertar({ origen: 'administrativa', inscrita_por_id: adminId });
      expect(await errorAl(accion)).toEqual(duplicada);
    });

    test('acepta una activa y una cancelada (límite)', async () => {
      const { id } = await insertar();
      await cancelar(id);
      expect(await errorAl(() => insertar())).toBeNull();
    });

    test('acepta dos canceladas (límite)', async () => {
      await insertar(cancelada());
      expect(await errorAl(() => insertar(cancelada()))).toBeNull();
    });

    test('rechaza reactivar una cancelada si ya hay otra activa', async () => {
      const { id } = await insertar(cancelada());
      await insertar();
      const reactivar = () =>
        client.query(
          `UPDATE inscripciones
           SET estado = 'activa', cancelada_por_id = NULL, cancelada_en = NULL
           WHERE id = $1`,
          [id]
        );
      expect(await errorAl(reactivar)).toEqual(duplicada);
    });
  });

  describe('cancelación', () => {
    const incoherente = { code: '23514', constraint: 'inscripciones_cancelacion_coherente' };

    test('acepta cancelar una activa indicando quién y cuándo', async () => {
      const { id } = await insertar();
      const fila = await cancelar(id);
      expect(fila).toMatchObject({ estado: 'cancelada', cancelada_por_id: anaId });
      expect(fila.cancelada_en).toBeInstanceOf(Date);
    });

    test.each(['cancelada_por_id', 'cancelada_en'])('rechaza cancelada sin %s', async (campo) => {
      expect(await errorAl(() => insertar(cancelada({ [campo]: null })))).toEqual(incoherente);
    });

    test('rechaza activa con quién canceló', async () => {
      expect(await errorAl(() => insertar({ cancelada_por_id: anaId }))).toEqual(incoherente);
    });

    test('rechaza activa con fecha de cancelación', async () => {
      expect(await errorAl(() => insertar({ cancelada_en: new Date() }))).toEqual(incoherente);
    });
  });

  describe('origen', () => {
    test('acepta que la administración inscriba a otra persona', async () => {
      const fila = await insertar({ origen: 'administrativa', inscrita_por_id: adminId });
      expect(fila).toMatchObject({ usuario_id: anaId, inscrita_por_id: adminId });
    });

    test('rechaza autogestión hecha por otra persona', async () => {
      expect(await errorAl(() => insertar({ inscrita_por_id: luisId }))).toEqual({
        code: '23514',
        constraint: 'inscripciones_autogestion_propia',
      });
    });

    test('acepta que el administrador se inscriba con origen administrativo (límite)', async () => {
      const accion = () =>
        insertar({ usuario_id: adminId, inscrita_por_id: adminId, origen: 'administrativa' });
      expect(await errorAl(accion)).toBeNull();
    });

    test('rechaza un origen no definido', async () => {
      expect(await errorAl(() => insertar({ origen: 'correo' }))).toEqual({
        code: '23514',
        constraint: 'inscripciones_origen_valido',
      });
    });

    test('rechaza un origen nulo', async () => {
      expect(await errorAl(() => insertar({ origen: null }))).toMatchObject({ code: '23502' });
    });
  });

  describe('estado', () => {
    test('rechaza un estado no definido', async () => {
      expect(await errorAl(() => insertar({ estado: 'pendiente' }))).toEqual({
        code: '23514',
        constraint: 'inscripciones_estado_valido',
      });
    });

    test('rechaza un estado nulo', async () => {
      expect(await errorAl(() => insertar({ estado: null }))).toMatchObject({ code: '23502' });
    });
  });

  describe('referencias e historial', () => {
    const sinReferencia = { code: '23503' };

    test('rechaza un evento que no existe', async () => {
      expect(await errorAl(() => insertar({ evento_id: -1 }))).toEqual({
        ...sinReferencia,
        constraint: 'inscripciones_evento_id_fkey',
      });
    });

    test.each([
      ['el titular', 'usuario_id', { origen: 'administrativa' }],
      ['quien inscribe', 'inscrita_por_id', { origen: 'administrativa' }],
      ['quien cancela', 'cancelada_por_id', { estado: 'cancelada', cancelada_en: new Date() }],
    ])('rechaza si no existe %s', async (_caso, campo, datos) => {
      expect(await errorAl(() => insertar({ ...datos, [campo]: -1 }))).toEqual({
        ...sinReferencia,
        constraint: `inscripciones_${campo}_fkey`,
      });
    });

    test('rechaza borrar un evento con inscripciones', async () => {
      await insertar();
      const borrar = () => client.query('DELETE FROM eventos WHERE id = $1', [eventoId]);
      expect(await errorAl(borrar)).toMatchObject(sinReferencia);
    });

    test('rechaza borrar a una persona con inscripciones', async () => {
      await insertar();
      const borrar = () => client.query('DELETE FROM usuarios WHERE id = $1', [anaId]);
      expect(await errorAl(borrar)).toMatchObject(sinReferencia);
    });
  });
});
