/* Prueba de interacción de las rutas de eventos (consultar, crear, editar, cancelar, inscribirse y participantes) con la base real
   (ruta → servicio → repositorios → PostgreSQL). Los casos de negocio están en tests/unit.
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
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de rutas de eventos.');
}
const describeConBase = hayBase ? describe : describe.skip;

jest.setTimeout(30000);

const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-ficticio-para-pruebas-de-eventos' };

describeConBase('Rutas de eventos con la base real', () => {
  const prefijo = `6${crypto.randomInt(10 ** 8).toString().padStart(8, '0')}`;
  const usuarioIds = [];
  const eventoIds = [];
  let siguienteUsuario = 0;
  let pool;
  let app;
  let token;
  let adminId;
  let pacienteId;

  async function crearUsuario(rol) {
    const numero = `${prefijo}${String(siguienteUsuario++).padStart(3, '0')}`;
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', $1, 'Persona Prueba', '1990-01-01', $2, 'hash-de-prueba', $3, 'estudiante')
       RETURNING id`,
      [numero, `eventos.${numero}@example.test`, rol]
    );
    usuarioIds.push(rows[0].id);
    return rows[0].id;
  }

  async function crearEvento({ cupos, estado = 'activo', fechaHora = '2099-01-01T10:00:00-05:00' }) {
    const { rows } = await pool.query(
      `INSERT INTO eventos (nombre, fecha_hora, cupos, estado, creado_por_id)
       VALUES ('Taller de prueba', $4, $1, $2, $3) RETURNING id`,
      [cupos, estado, adminId, fechaHora]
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

  function get(ruta) {
    return request(app).get(ruta).set('Authorization', `Bearer ${token}`);
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl });
    app = createApp({ db: pool, config, logger: { info: jest.fn(), error: jest.fn() } });
    adminId = await crearUsuario('administrador');
    pacienteId = await crearUsuario('paciente');
    token = jwt.sign({ sub: String(pacienteId) }, config.jwtSecret, { algorithm: 'HS256' });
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

  test('la lista cuenta solo las inscripciones activas y muestra los cancelados con su estado', async () => {
    const tallerId = await crearEvento({ cupos: 3 });
    const canceladoId = await crearEvento({ cupos: 10, estado: 'cancelado' });
    const otroId = await crearUsuario('paciente');
    await inscribir(tallerId, pacienteId);
    await inscribir(tallerId, otroId, 'cancelada');

    const respuesta = await get('/api/eventos');

    expect(respuesta.status).toBe(200);
    const porId = Object.fromEntries(respuesta.body.eventos.map((evento) => [evento.id, evento]));
    expect(porId[tallerId]).toEqual({
      id: tallerId,
      nombre: 'Taller de prueba',
      descripcion: null,
      fecha_hora: '2099-01-01T15:00:00.000Z',
      cupos: 3,
      estado: 'activo',
      cupos_ocupados: 1,
      cupos_restantes: 2,
    });
    expect(porId[canceladoId]).toMatchObject({ estado: 'cancelado', cupos_ocupados: 0, cupos_restantes: 10 });
  });

  test('el detalle de un evento trae los mismos cupos que la lista', async () => {
    const eventoId = await crearEvento({ cupos: 2 });
    await inscribir(eventoId, pacienteId);

    const respuesta = await get(`/api/eventos/${eventoId}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.evento).toMatchObject({ id: eventoId, cupos: 2, cupos_ocupados: 1, cupos_restantes: 1 });
  });

  test('el administrador crea un evento y luego aparece con todos sus cupos libres', async () => {
    const tokenAdmin = jwt.sign({ sub: String(adminId) }, config.jwtSecret, { algorithm: 'HS256' });

    const creacion = await request(app)
      .post('/api/eventos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ nombre: `Charla ${prefijo}`, fecha_hora: '2099-05-04T09:30', cupos: '15', creado_por_id: pacienteId });

    expect(creacion.status).toBe(201);
    const { evento } = creacion.body;
    eventoIds.push(evento.id);
    expect(evento).toMatchObject({
      nombre: `Charla ${prefijo}`,
      fecha_hora: '2099-05-04T14:30:00.000Z',
      cupos: 15,
      estado: 'activo',
      creado_por_id: adminId,
    });

    const detalle = await get(`/api/eventos/${evento.id}`);
    expect(detalle.body.evento).toMatchObject({ cupos_ocupados: 0, cupos_restantes: 15 });
  });

  test('un paciente no puede crear eventos y no se guarda nada', async () => {
    const nombre = `Prohibido ${prefijo}`;

    const respuesta = await request(app)
      .post('/api/eventos')
      .set('Authorization', `Bearer ${token}`)
      .send({ nombre, fecha_hora: '2099-05-04T09:30', cupos: 15 });

    expect(respuesta.status).toBe(403);
    const { rows } = await pool.query('SELECT id FROM eventos WHERE nombre = $1', [nombre]);
    expect(rows).toEqual([]);
  });

  describe('POST /api/eventos/:id/inscripciones', () => {
    function inscribirPorRuta(eventoId, comoToken, cuerpo = {}) {
      return request(app)
        .post(`/api/eventos/${eventoId}/inscripciones`)
        .set('Authorization', `Bearer ${comoToken}`)
        .send(cuerpo);
    }

    async function filasDe(eventoId) {
      const { rows } = await pool.query(
        `SELECT usuario_id, origen, inscrita_por_id, estado FROM inscripciones WHERE evento_id = $1 ORDER BY id`,
        [eventoId]
      );
      return rows;
    }

    test('el paciente se inscribe, ocupa el último cupo y el siguiente recibe 409', async () => {
      const eventoId = await crearEvento({ cupos: 1 });
      const otroId = await crearUsuario('paciente');
      const tokenOtro = jwt.sign({ sub: String(otroId) }, config.jwtSecret, { algorithm: 'HS256' });

      const respuesta = await inscribirPorRuta(eventoId, token);

      expect(respuesta.status).toBe(201);
      expect(respuesta.body.inscripcion).toMatchObject({
        evento_id: eventoId,
        usuario_id: pacienteId,
        estado: 'activa',
        origen: 'autogestion',
      });

      const sinCupo = await inscribirPorRuta(eventoId, tokenOtro);
      expect(sinCupo.status).toBe(409);
      expect(sinCupo.body.error.mensaje).toBe('Este evento ya no tiene cupos disponibles.');

      expect(await filasDe(eventoId)).toEqual([
        { usuario_id: pacienteId, origen: 'autogestion', inscrita_por_id: pacienteId, estado: 'activa' },
      ]);
    });

    test('el administrador inscribe a otra persona y queda registrado quién lo hizo', async () => {
      const eventoId = await crearEvento({ cupos: 5 });
      const tokenAdmin = jwt.sign({ sub: String(adminId) }, config.jwtSecret, { algorithm: 'HS256' });

      const respuesta = await inscribirPorRuta(eventoId, tokenAdmin, { titular_id: pacienteId });

      expect(respuesta.status).toBe(201);
      expect(await filasDe(eventoId)).toEqual([
        { usuario_id: pacienteId, origen: 'administrativa', inscrita_por_id: adminId, estado: 'activa' },
      ]);
    });

    test('un paciente no puede inscribir a otra persona y no se guarda nada', async () => {
      const eventoId = await crearEvento({ cupos: 5 });
      const otroId = await crearUsuario('paciente');

      const respuesta = await inscribirPorRuta(eventoId, token, { titular_id: otroId });

      expect(respuesta.status).toBe(403);
      expect(respuesta.body.error.codigo).toBe('TITULAR_NO_PERMITIDO');
      expect(await filasDe(eventoId)).toEqual([]);
    });
  });

  describe('GET /api/eventos/:id/inscripciones', () => {
    test('el administrador ve a los participantes con su nombre, primero los activos', async () => {
      const eventoId = await crearEvento({ cupos: 5 });
      const otroId = await crearUsuario('paciente');
      await inscribir(eventoId, otroId, 'cancelada');
      await inscribir(eventoId, pacienteId);
      const tokenAdmin = jwt.sign({ sub: String(adminId) }, config.jwtSecret, { algorithm: 'HS256' });

      const respuesta = await request(app)
        .get(`/api/eventos/${eventoId}/inscripciones`)
        .set('Authorization', `Bearer ${tokenAdmin}`);

      expect(respuesta.status).toBe(200);
      expect(respuesta.body.participantes).toEqual([
        expect.objectContaining({ usuario_id: pacienteId, nombre_completo: 'Persona Prueba', estado: 'activa' }),
        expect.objectContaining({ usuario_id: otroId, nombre_completo: 'Persona Prueba', estado: 'cancelada' }),
      ]);
      expect(respuesta.body.participantes[0]).not.toHaveProperty('correo');
      expect(respuesta.body.participantes[0]).not.toHaveProperty('numero_documento');
    });

    test('un paciente no puede ver los participantes', async () => {
      const eventoId = await crearEvento({ cupos: 5 });

      const respuesta = await get(`/api/eventos/${eventoId}/inscripciones`);

      expect(respuesta.status).toBe(403);
    });
  });

  describe('PATCH /api/eventos/:id', () => {
    function editarPorRuta(eventoId, comoToken, cuerpo) {
      return request(app).patch(`/api/eventos/${eventoId}`).set('Authorization', `Bearer ${comoToken}`).send(cuerpo);
    }

    async function filaDe(eventoId) {
      const { rows } = await pool.query('SELECT nombre, cupos, fecha_hora FROM eventos WHERE id = $1', [eventoId]);
      return rows[0];
    }

    test('el administrador cambia nombre, fecha y cupos, y se guardan en la base', async () => {
      const eventoId = await crearEvento({ cupos: 5 });
      await inscribir(eventoId, pacienteId);
      const tokenAdmin = jwt.sign({ sub: String(adminId) }, config.jwtSecret, { algorithm: 'HS256' });

      const respuesta = await editarPorRuta(eventoId, tokenAdmin, {
        nombre: 'Taller editado',
        fecha_hora: '2099-02-01T09:30',
        cupos: '8',
      });

      expect(respuesta.status).toBe(200);
      expect(respuesta.body.evento).toMatchObject({ id: eventoId, cupos: 8, cupos_ocupados: 1, cupos_restantes: 7 });
      const fila = await filaDe(eventoId);
      expect(fila).toMatchObject({ nombre: 'Taller editado', cupos: 8 });
      expect(fila.fecha_hora.toISOString()).toBe('2099-02-01T14:30:00.000Z');
    });

    test('los cupos no bajan de las inscripciones activas y no se guarda nada', async () => {
      const eventoId = await crearEvento({ cupos: 5 });
      const otroId = await crearUsuario('paciente');
      await inscribir(eventoId, pacienteId);
      await inscribir(eventoId, otroId);
      const tokenAdmin = jwt.sign({ sub: String(adminId) }, config.jwtSecret, { algorithm: 'HS256' });

      const respuesta = await editarPorRuta(eventoId, tokenAdmin, { cupos: 1, nombre: 'No debe guardarse' });

      expect(respuesta.status).toBe(409);
      expect(respuesta.body.error.mensaje).toBe('Los cupos no pueden ser menos que las 2 inscripciones activas.');
      expect(await filaDe(eventoId)).toMatchObject({ nombre: 'Taller de prueba', cupos: 5 });
    });

    test('un paciente no puede editar y el evento no cambia', async () => {
      const eventoId = await crearEvento({ cupos: 5 });

      const respuesta = await editarPorRuta(eventoId, token, { cupos: 50 });

      expect(respuesta.status).toBe(403);
      expect(await filaDe(eventoId)).toMatchObject({ cupos: 5 });
    });
  });

  describe('DELETE /api/eventos/:id', () => {
    function cancelarPorRuta(eventoId, comoToken) {
      return request(app).delete(`/api/eventos/${eventoId}`).set('Authorization', `Bearer ${comoToken}`);
    }

    test('el administrador cancela: la inscripción se conserva y no se admiten nuevas', async () => {
      const eventoId = await crearEvento({ cupos: 5 });
      await inscribir(eventoId, pacienteId);
      const otroId = await crearUsuario('paciente');
      const tokenAdmin = jwt.sign({ sub: String(adminId) }, config.jwtSecret, { algorithm: 'HS256' });
      const tokenOtro = jwt.sign({ sub: String(otroId) }, config.jwtSecret, { algorithm: 'HS256' });

      const respuesta = await cancelarPorRuta(eventoId, tokenAdmin);

      expect(respuesta.status).toBe(200);
      expect(respuesta.body.evento).toMatchObject({ id: eventoId, estado: 'cancelado', cupos_ocupados: 1 });
      const { rows } = await pool.query('SELECT estado FROM inscripciones WHERE evento_id = $1', [eventoId]);
      expect(rows).toEqual([{ estado: 'activa' }]);

      const nueva = await request(app)
        .post(`/api/eventos/${eventoId}/inscripciones`)
        .set('Authorization', `Bearer ${tokenOtro}`)
        .send({});
      expect(nueva.status).toBe(409);
      expect(nueva.body.error.mensaje).toBe('Este evento fue cancelado.');

      const otraVez = await cancelarPorRuta(eventoId, tokenAdmin);
      expect(otraVez.status).toBe(409);
      expect(otraVez.body.error.codigo).toBe('EVENTO_YA_CANCELADO');
    });

    test('un evento que ya ocurrió no se cancela y sigue activo', async () => {
      const eventoId = await crearEvento({ cupos: 5, fechaHora: '2020-01-01T10:00:00-05:00' });
      const tokenAdmin = jwt.sign({ sub: String(adminId) }, config.jwtSecret, { algorithm: 'HS256' });

      const respuesta = await cancelarPorRuta(eventoId, tokenAdmin);

      expect(respuesta.status).toBe(409);
      expect(respuesta.body.error.mensaje).toBe('Este evento ya ocurrió.');
      const { rows } = await pool.query('SELECT estado FROM eventos WHERE id = $1', [eventoId]);
      expect(rows).toEqual([{ estado: 'activo' }]);
    });

    test('un paciente no puede cancelar y el evento sigue activo', async () => {
      const eventoId = await crearEvento({ cupos: 5 });

      const respuesta = await cancelarPorRuta(eventoId, token);

      expect(respuesta.status).toBe(403);
      const { rows } = await pool.query('SELECT estado FROM eventos WHERE id = $1', [eventoId]);
      expect(rows).toEqual([{ estado: 'activo' }]);
    });
  });

  test('un evento que no existe responde 404', async () => {
    const respuesta = await get('/api/eventos/999999999');

    expect(respuesta.status).toBe(404);
    expect(respuesta.body.error).toEqual({ codigo: 'EVENTO_NO_ENCONTRADO', mensaje: 'El evento no existe.' });
  });
});
