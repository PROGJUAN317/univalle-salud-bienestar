/* Prueba de interacción de GET y DELETE /api/inscripciones con la base real
   (ruta → servicio → repositorio → PostgreSQL). Los casos de negocio están en tests/unit.
   La aplicación usa el pool directamente, así que los datos se confirman de verdad:
   cada ejecución usa documentos únicos y borra lo que creó al terminar.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de rutas de inscripciones.');
}
const describeConBase = hayBase ? describe : describe.skip;

jest.setTimeout(30000);

const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-ficticio-para-pruebas-de-inscripciones' };

describeConBase('Rutas de inscripciones con la base real', () => {
  const prefijo = `5${crypto.randomInt(10 ** 8).toString().padStart(8, '0')}`;
  const usuarioIds = [];
  const eventoIds = [];
  let siguienteUsuario = 0;
  let pool;
  let app;
  let adminId;
  let anaId;
  let luisId;
  let tallerId;
  let canceladoId;

  async function crearUsuario(rol) {
    const numero = `${prefijo}${String(siguienteUsuario++).padStart(3, '0')}`;
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', $1, 'Persona Prueba', '1990-01-01', $2, 'hash-de-prueba', $3, 'estudiante')
       RETURNING id`,
      [numero, `inscripciones.${numero}@example.test`, rol]
    );
    usuarioIds.push(rows[0].id);
    return rows[0].id;
  }

  async function crearEvento(nombre, estado = 'activo') {
    const { rows } = await pool.query(
      `INSERT INTO eventos (nombre, fecha_hora, cupos, estado, creado_por_id)
       VALUES ($1, '2099-01-01T10:00:00-05:00', 10, $2, $3) RETURNING id`,
      [nombre, estado, adminId]
    );
    eventoIds.push(rows[0].id);
    return rows[0].id;
  }

  async function inscribir(eventoId, usuarioId, estado = 'activa') {
    const cancelada = estado === 'cancelada';
    await pool.query(
      `INSERT INTO inscripciones (
         evento_id, usuario_id, estado, origen, inscrita_por_id, cancelada_por_id, cancelada_en
       ) VALUES ($1, $2, $3, 'autogestion', $2, $4, $5)`,
      [eventoId, usuarioId, estado, cancelada ? usuarioId : null, cancelada ? new Date() : null]
    );
  }

  function consultar(usuarioId, consulta = '') {
    const token = jwt.sign({ sub: String(usuarioId) }, config.jwtSecret, { algorithm: 'HS256' });
    return request(app).get(`/api/inscripciones${consulta}`).set('Authorization', `Bearer ${token}`);
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl });
    app = createApp({ db: pool, config, logger: { info: jest.fn(), error: jest.fn() } });
    adminId = await crearUsuario('administrador');
    anaId = await crearUsuario('paciente');
    luisId = await crearUsuario('paciente');
    tallerId = await crearEvento('Taller activo');
    canceladoId = await crearEvento('Charla cancelada', 'cancelado');
    await inscribir(tallerId, anaId);
    await inscribir(canceladoId, anaId);
    await inscribir(tallerId, luisId, 'cancelada');
  });

  afterAll(async () => {
    if (eventoIds.length) {
      await pool.query('DELETE FROM inscripciones WHERE evento_id = ANY($1)', [eventoIds]);
      await pool.query('DELETE FROM eventos WHERE id = ANY($1)', [eventoIds]);
    }
    if (usuarioIds.length) {
      await pool.query('DELETE FROM usuarios WHERE id = ANY($1)', [usuarioIds]);
    }
    await pool.end();
  });

  test('un paciente ve solo las suyas, con la del evento cancelado marcada', async () => {
    const respuesta = await consultar(anaId);

    expect(respuesta.status).toBe(200);
    const porEvento = Object.fromEntries(respuesta.body.inscripciones.map((i) => [i.evento.id, i]));
    expect(respuesta.body.inscripciones.every((i) => i.usuario_id === anaId)).toBe(true);
    expect(porEvento[tallerId]).toMatchObject({
      estado: 'activa',
      evento: { id: tallerId, nombre: 'Taller activo', fecha_hora: '2099-01-01T15:00:00.000Z', estado: 'activo' },
    });
    expect(porEvento[canceladoId]).toMatchObject({ estado: 'activa', evento: { estado: 'cancelado' } });
  });

  test('un paciente que pide las de otra persona recibe 403', async () => {
    const respuesta = await consultar(anaId, `?usuario_id=${luisId}`);

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('TITULAR_NO_PERMITIDO');
  });

  test('el administrador filtra por evento y por estado', async () => {
    const delTaller = await consultar(adminId, `?evento_id=${tallerId}`);
    expect(delTaller.status).toBe(200);
    expect(delTaller.body.inscripciones.map((i) => [i.usuario_id, i.estado])).toEqual([
      [anaId, 'activa'],
      [luisId, 'cancelada'],
    ]);

    const canceladas = await consultar(adminId, `?evento_id=${tallerId}&estado=cancelada`);
    expect(canceladas.body.inscripciones.map((i) => i.usuario_id)).toEqual([luisId]);
  });

  test('el administrador filtra por persona', async () => {
    const respuesta = await consultar(adminId, `?usuario_id=${luisId}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.inscripciones).toHaveLength(1);
    expect(respuesta.body.inscripciones[0]).toMatchObject({ usuario_id: luisId, estado: 'cancelada' });
  });
  describe('DELETE /api/inscripciones/:id', () => {
    async function inscripcionNueva(usuarioId) {
      const eventoId = await crearEvento('Evento para cancelar');
      const { rows } = await pool.query(
        `INSERT INTO inscripciones (evento_id, usuario_id, origen, inscrita_por_id)
         VALUES ($1, $2, 'autogestion', $2) RETURNING id`,
        [eventoId, usuarioId]
      );
      return rows[0].id;
    }

    function cancelarComo(usuarioId, inscripcionId) {
      const token = jwt.sign({ sub: String(usuarioId) }, config.jwtSecret, { algorithm: 'HS256' });
      return request(app).delete(`/api/inscripciones/${inscripcionId}`).set('Authorization', `Bearer ${token}`);
    }

    async function filaDe(inscripcionId) {
      const { rows } = await pool.query(
        'SELECT estado, cancelada_por_id FROM inscripciones WHERE id = $1',
        [inscripcionId]
      );
      return rows[0];
    }

    test('la persona cancela la suya: la fila queda cancelada y una segunda vez responde 409', async () => {
      const id = await inscripcionNueva(anaId);

      const respuesta = await cancelarComo(anaId, id);

      expect(respuesta.status).toBe(200);
      expect(respuesta.body.inscripcion).toMatchObject({ id, estado: 'cancelada', cancelada_por_id: anaId });
      expect(await filaDe(id)).toEqual({ estado: 'cancelada', cancelada_por_id: anaId });

      const otraVez = await cancelarComo(anaId, id);
      expect(otraVez.status).toBe(409);
      expect(otraVez.body.error.codigo).toBe('INSCRIPCION_YA_CANCELADA');
    });

    test('la de otra persona responde 404 y no se modifica', async () => {
      const id = await inscripcionNueva(luisId);

      const respuesta = await cancelarComo(anaId, id);

      expect(respuesta.status).toBe(404);
      expect(respuesta.body.error).toEqual({ codigo: 'INSCRIPCION_NO_ENCONTRADA', mensaje: 'La inscripción no existe.' });
      expect(await filaDe(id)).toEqual({ estado: 'activa', cancelada_por_id: null });
    });

    test('el administrador cancela la de otra persona y queda registrado', async () => {
      const id = await inscripcionNueva(luisId);

      const respuesta = await cancelarComo(adminId, id);

      expect(respuesta.status).toBe(200);
      expect(await filaDe(id)).toEqual({ estado: 'cancelada', cancelada_por_id: adminId });
    });
  });
});
