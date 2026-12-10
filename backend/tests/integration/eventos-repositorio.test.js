/* Pruebas del repositorio de eventos.
   Cada prueba usa una transacción que se revierte al terminar.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const { Pool } = require('pg');
const { env } = require('../../src/config/env');
const eventos = require('../../src/repositories/eventos');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de repositorio.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('Repositorio de eventos', () => {
  let pool;
  let client;
  let adminId;
  let anaId;
  let luisId;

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

  function datos(cambios = {}) {
    return {
      nombre: 'Taller de prueba',
      descripcion: 'Detalles del taller',
      fecha_hora: '2099-01-01T10:00:00-05:00',
      cupos: 20,
      creado_por_id: adminId,
      ...cambios,
    };
  }

  async function inscribir(eventoId, usuarioId, estado = 'activa') {
    const cancelada = estado === 'cancelada';
    await client.query(
      `INSERT INTO inscripciones (
         evento_id, usuario_id, estado, origen, inscrita_por_id, cancelada_por_id, cancelada_en
       ) VALUES ($1, $2, $3, 'autogestion', $2, $4, $5)`,
      [eventoId, usuarioId, estado, cancelada ? usuarioId : null, cancelada ? new Date() : null]
    );
  }

  async function listado(id) {
    return (await eventos.listar(client)).find((evento) => evento.id === id);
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
  }, 30000);

  afterEach(async () => {
    await client.query('ROLLBACK');
    client.release();
  });

  describe('crear', () => {
    test('válido: devuelve el evento guardado, activo por defecto', async () => {
      const evento = await eventos.crear(client, datos());
      expect(evento).toMatchObject({
        nombre: 'Taller de prueba',
        descripcion: 'Detalles del taller',
        fecha_hora: new Date('2099-01-01T10:00:00-05:00'),
        cupos: 20,
        estado: 'activo',
        creado_por_id: adminId,
      });
      expect(evento.id).toBeDefined();
      expect(evento.creado_en).toBeInstanceOf(Date);
    });

    test('límite: acepta un evento sin descripción y con 1 cupo', async () => {
      const evento = await eventos.crear(client, datos({ descripcion: undefined, cupos: 1 }));
      expect(evento).toMatchObject({ descripcion: null, cupos: 1 });
    });

    test('guarda el texto tal cual, sin interpretarlo como SQL', async () => {
      const nombre = "Taller'); DELETE FROM eventos; --";
      const evento = await eventos.crear(client, datos({ nombre }));
      expect((await eventos.buscarPorId(client, evento.id)).nombre).toBe(nombre);
    });

    test('rechazo: 0 cupos', async () => {
      await expect(eventos.crear(client, datos({ cupos: 0 }))).rejects.toMatchObject({
        code: '23514',
        constraint: 'eventos_cupos_positivos',
      });
    });

    test('rechazo: el creador no existe', async () => {
      await expect(eventos.crear(client, datos({ creado_por_id: '-1' }))).rejects.toMatchObject({
        code: '23503',
        constraint: 'eventos_creado_por_id_fkey',
      });
    });
  });

  describe('buscarPorId', () => {
    test('válido: devuelve el evento pedido', async () => {
      const evento = await eventos.crear(client, datos());
      await eventos.crear(client, datos({ nombre: 'Otro taller' }));
      await expect(eventos.buscarPorId(client, evento.id)).resolves.toEqual(evento);
    });

    test('rechazo: devuelve null si no existe', async () => {
      await expect(eventos.buscarPorId(client, '-1')).resolves.toBeNull();
    });
  });

  describe('bloquearPorId', () => {
    test('válido: devuelve el evento pedido', async () => {
      const evento = await eventos.crear(client, datos());
      await expect(eventos.bloquearPorId(client, evento.id)).resolves.toEqual(evento);
    });

    test('rechazo: devuelve null si no existe', async () => {
      await expect(eventos.bloquearPorId(client, '-1')).resolves.toBeNull();
    });

    test('bloquea la fila hasta que termine la transacción', async () => {
      // Otra conexión necesita ver el evento, así que se confirma aquí y se borra al final.
      const otro = await pool.connect();
      const numero = `9${Date.now().toString().slice(-9)}`;
      let creadorId;
      let eventoId;
      try {
        ({ rows: [{ id: creadorId }] } = await otro.query(
          `INSERT INTO usuarios (
             tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
             correo, contrasena_hash, rol, vinculo
           ) VALUES ('CC', $1, 'Persona Prueba', '1990-01-01', $2, 'hash', 'administrador', 'trabajador')
           RETURNING id`,
          [numero, `bloqueo.${numero}@example.test`]
        ));
        ({ id: eventoId } = await eventos.crear(otro, datos({ creado_por_id: creadorId })));

        await eventos.bloquearPorId(client, eventoId);

        // NOWAIT falla de inmediato si otra transacción tiene la fila bloqueada.
        await expect(
          otro.query('SELECT id FROM eventos WHERE id = $1 FOR UPDATE NOWAIT', [eventoId])
        ).rejects.toMatchObject({ code: '55P03' });
      } finally {
        await client.query('ROLLBACK');
        await client.query('BEGIN');
        if (eventoId) await otro.query('DELETE FROM eventos WHERE id = $1', [eventoId]);
        if (creadorId) await otro.query('DELETE FROM usuarios WHERE id = $1', [creadorId]);
        otro.release();
      }
    });
  });

  describe('listar', () => {
    test('válido: cuenta por separado las inscripciones activas de cada evento', async () => {
      const uno = await eventos.crear(client, datos());
      const otro = await eventos.crear(client, datos({ nombre: 'Otro taller' }));
      await inscribir(uno.id, anaId);
      await inscribir(uno.id, luisId);
      await inscribir(otro.id, anaId);
      expect(await listado(uno.id)).toEqual({ ...uno, cupos_ocupados: 2 });
      expect(await listado(otro.id)).toEqual({ ...otro, cupos_ocupados: 1 });
    });

    test('límite: un evento sin inscripciones tiene 0 cupos ocupados', async () => {
      const evento = await eventos.crear(client, datos());
      expect((await listado(evento.id)).cupos_ocupados).toBe(0);
    });

    test('límite: no cuenta las inscripciones canceladas', async () => {
      const evento = await eventos.crear(client, datos());
      await inscribir(evento.id, anaId, 'cancelada');
      expect((await listado(evento.id)).cupos_ocupados).toBe(0);
      await inscribir(evento.id, anaId);
      expect((await listado(evento.id)).cupos_ocupados).toBe(1);
    });

    test('límite: incluye los eventos cancelados con su estado', async () => {
      const evento = await eventos.crear(client, datos());
      await client.query("UPDATE eventos SET estado = 'cancelado' WHERE id = $1", [evento.id]);
      expect((await listado(evento.id)).estado).toBe('cancelado');
    });

    test('ordena por fecha, del más próximo al más lejano', async () => {
      const lejano = await eventos.crear(client, datos({ fecha_hora: '2099-02-01T10:00:00-05:00' }));
      const proximo = await eventos.crear(client, datos());
      const ids = (await eventos.listar(client))
        .map((evento) => evento.id)
        .filter((id) => [lejano.id, proximo.id].includes(id));
      expect(ids).toEqual([proximo.id, lejano.id]);
    });

    test('hace una sola consulta aunque haya varios eventos', async () => {
      await eventos.crear(client, datos());
      await eventos.crear(client, datos({ nombre: 'Otro taller' }));
      const db = { query: jest.fn((...args) => client.query(...args)) };
      await eventos.listar(db);
      expect(db.query).toHaveBeenCalledTimes(1);
    });
  });
});
