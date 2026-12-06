/* Pruebas del repositorio de inscripciones.
   Cada prueba usa una transacción que se revierte al terminar.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const { Pool } = require('pg');
const { env } = require('../../src/config/env');
const inscripciones = require('../../src/repositories/inscripciones');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de repositorio.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('Repositorio de inscripciones', () => {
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

  function crear(cambios = {}) {
    return inscripciones.crear(client, {
      evento_id: eventoId,
      usuario_id: anaId,
      origen: 'autogestion',
      inscrita_por_id: anaId,
      ...cambios,
    });
  }

  function crearDeLuis(cambios = {}) {
    return crear({ usuario_id: luisId, inscrita_por_id: luisId, ...cambios });
  }

  // El savepoint permite seguir usando la transacción después del error.
  async function errorAl(accion) {
    await client.query('SAVEPOINT intento');
    try {
      await accion();
      return null;
    } catch (error) {
      return error;
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT intento');
    }
  }

  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  });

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

  describe('crear', () => {
    test('válido: devuelve la inscripción activa y sin datos de cancelación', async () => {
      const fila = await crear();
      expect(fila).toMatchObject({
        evento_id: eventoId,
        usuario_id: anaId,
        estado: 'activa',
        origen: 'autogestion',
        inscrita_por_id: anaId,
        cancelada_por_id: null,
        cancelada_en: null,
      });
      expect(fila.id).toBeDefined();
      expect(fila.creada_en).toBeInstanceOf(Date);
    });

    test('válido: guarda quién inscribió en una inscripción administrativa', async () => {
      const fila = await crear({ origen: 'administrativa', inscrita_por_id: adminId });
      expect(fila).toMatchObject({
        usuario_id: anaId,
        origen: 'administrativa',
        inscrita_por_id: adminId,
      });
    });

    test('válido: la misma persona en otro evento y otra persona en el mismo evento', async () => {
      await crear();
      expect((await crear({ evento_id: otroEventoId })).estado).toBe('activa');
      expect((await crearDeLuis()).estado).toBe('activa');
    });

    test('rechazo: un duplicado activo lanza InscripcionDuplicada y conserva la primera', async () => {
      const primera = await crear();
      expect(await errorAl(() => crear())).toBeInstanceOf(inscripciones.InscripcionDuplicada);
      expect(await inscripciones.buscarPorId(client, primera.id)).toEqual(primera);
      expect(await inscripciones.contarActivasPorEvento(client, eventoId)).toBe(1);
    });

    test('límite: permite volver a inscribirse después de cancelar', async () => {
      const primera = await crear();
      await inscripciones.cancelar(client, { id: primera.id, cancelada_por_id: anaId });
      const segunda = await crear();
      expect(segunda.id).not.toBe(primera.id);
      expect(segunda.estado).toBe('activa');
      expect((await inscripciones.buscarPorId(client, primera.id)).estado).toBe('cancelada');
    });

    test('rechazo: un evento inexistente conserva el error de la base', async () => {
      const error = await errorAl(() => crear({ evento_id: '-1' }));
      expect(error).not.toBeInstanceOf(inscripciones.InscripcionDuplicada);
      expect(error).toMatchObject({
        code: '23503',
        constraint: 'inscripciones_evento_id_fkey',
      });
    });

    test('rechazo: una violación de unicidad distinta no se confunde con un duplicado', async () => {
      const original = Object.assign(new Error('otra'), { code: '23505', constraint: 'otra_unica' });
      const db = { query: jest.fn().mockRejectedValue(original) };
      await expect(inscripciones.crear(db, {})).rejects.toBe(original);
    });
  });

  describe('contarActivasPorEvento', () => {
    test('válido: cuenta solo las activas del evento pedido', async () => {
      const deAna = await crear();
      await crearDeLuis();
      await crear({ evento_id: otroEventoId });
      expect(await inscripciones.contarActivasPorEvento(client, eventoId)).toBe(2);
      await inscripciones.cancelar(client, { id: deAna.id, cancelada_por_id: anaId });
      expect(await inscripciones.contarActivasPorEvento(client, eventoId)).toBe(1);
    });

    test('límite: devuelve 0 sin inscripciones y cuando la única está cancelada', async () => {
      expect(await inscripciones.contarActivasPorEvento(client, eventoId)).toBe(0);
      const fila = await crear();
      await inscripciones.cancelar(client, { id: fila.id, cancelada_por_id: anaId });
      expect(await inscripciones.contarActivasPorEvento(client, eventoId)).toBe(0);
    });
  });

  describe('buscarActivaPorEventoYUsuario', () => {
    function buscar() {
      return inscripciones.buscarActivaPorEventoYUsuario(client, {
        evento_id: eventoId,
        usuario_id: anaId,
      });
    }

    test('válido: devuelve la inscripción de esa persona en ese evento', async () => {
      await crearDeLuis();
      await crear({ evento_id: otroEventoId });
      const fila = await crear();
      expect(await buscar()).toEqual(fila);
    });

    test('rechazo: devuelve null si solo hay de otra persona o de otro evento', async () => {
      await crearDeLuis();
      await crear({ evento_id: otroEventoId });
      expect(await buscar()).toBeNull();
    });

    test('límite: ignora la cancelada y encuentra la nueva activa', async () => {
      const primera = await crear();
      await inscripciones.cancelar(client, { id: primera.id, cancelada_por_id: anaId });
      expect(await buscar()).toBeNull();
      const segunda = await crear();
      expect(await buscar()).toEqual(segunda);
    });
  });

  describe('buscarPorId', () => {
    test('válido: devuelve la inscripción pedida', async () => {
      const fila = await crear();
      await crearDeLuis();
      expect(await inscripciones.buscarPorId(client, fila.id)).toEqual(fila);
    });

    test('rechazo: devuelve null si no existe', async () => {
      expect(await inscripciones.buscarPorId(client, '-1')).toBeNull();
    });
  });

  describe('cancelar', () => {
    test('válido: guarda quién y cuándo, sin borrar la fila ni tocar otras', async () => {
      const fila = await crear();
      const deLuis = await crearDeLuis();
      const cancelada = await inscripciones.cancelar(client, {
        id: fila.id,
        cancelada_por_id: adminId,
      });
      expect(cancelada).toEqual({
        ...fila,
        estado: 'cancelada',
        cancelada_por_id: adminId,
        cancelada_en: expect.any(Date),
      });
      expect(await inscripciones.buscarPorId(client, fila.id)).toEqual(cancelada);
      expect(await inscripciones.buscarPorId(client, deLuis.id)).toEqual(deLuis);
    });

    test('rechazo: cancelar dos veces devuelve null y conserva la primera cancelación', async () => {
      const fila = await crear();
      const primera = await inscripciones.cancelar(client, { id: fila.id, cancelada_por_id: anaId });
      expect(
        await inscripciones.cancelar(client, { id: fila.id, cancelada_por_id: adminId })
      ).toBeNull();
      expect(await inscripciones.buscarPorId(client, fila.id)).toEqual(primera);
    });

    test('rechazo: devuelve null si no existe', async () => {
      expect(
        await inscripciones.cancelar(client, { id: '-1', cancelada_por_id: anaId })
      ).toBeNull();
    });
  });
});
