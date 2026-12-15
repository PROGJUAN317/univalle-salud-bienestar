/* Prueba de interacción del servicio de eventos con la base real
   (servicio → repositorio → PostgreSQL). Los casos de negocio están en tests/unit.
   Cada prueba usa una transacción que se revierte al terminar.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const { Pool } = require('pg');
const { env } = require('../../src/config/env');
const { crearServicioEventos } = require('../../src/services/eventos');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas del servicio.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('Servicio de eventos con la base real', () => {
  let pool;
  let client;
  let servicio;
  let adminId;

  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  });

  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    client = await pool.connect();
    await client.query('BEGIN');
    servicio = crearServicioEventos({ db: client, enTransaccion: (db, operacion) => operacion(db) });
    const { rows } = await client.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', '9000000001', 'Persona Prueba', '1990-01-01', 'admin.eventos@example.test',
                 'hash-de-prueba', 'administrador', 'trabajador')
       RETURNING id`
    );
    adminId = rows[0].id;
  });

  afterEach(async () => {
    await client.query('ROLLBACK');
    client.release();
  });

  test('guarda el evento activo, con la hora de Colombia y quién lo creó', async () => {
    const evento = await servicio.crearEvento({
      nombre: '  Taller de yoga  ',
      fecha_hora: '2099-03-10T15:00',
      cupos: 1,
      creadoPorId: adminId,
    });

    expect(evento).toMatchObject({
      nombre: 'Taller de yoga',
      descripcion: null,
      cupos: 1,
      estado: 'activo',
      creado_por_id: adminId,
    });
    expect(evento.fecha_hora.toISOString()).toBe('2099-03-10T20:00:00.000Z');

    const { rows } = await client.query('SELECT nombre FROM eventos WHERE id = $1', [evento.id]);
    expect(rows).toEqual([{ nombre: 'Taller de yoga' }]);
  });

  test('con datos por corregir no guarda nada', async () => {
    const { rows: [{ antes }] } = await client.query('SELECT COUNT(*)::int AS antes FROM eventos');

    await expect(servicio.crearEvento({
      nombre: 'Taller',
      fecha_hora: '2000-01-01T10:00',
      cupos: 0,
      creadoPorId: adminId,
    })).rejects.toMatchObject({ codigo: 'DATOS_INVALIDOS' });

    const { rows: [{ despues }] } = await client.query('SELECT COUNT(*)::int AS despues FROM eventos');
    expect(despues).toBe(antes);
  });
});
