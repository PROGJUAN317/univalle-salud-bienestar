const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');
const citasRepository = require('../../src/repositories/citas');
const profesionalesRepository = require('../../src/repositories/profesionales');

const config = {
  nodeEnv: 'test',
  trustProxyHops: 0,
  jwtSecret: 'secreto-ficticio-para-rutas-de-citas',
};
const hayBase = Boolean(env.databaseUrl);
if (process.env.CI && !hayBase) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de rutas de citas.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('POST /api/citas con PostgreSQL', () => {
  let pool;
  let siguienteUsuario = 0;
  const prefijo = crypto.randomInt(100000000, 999999999).toString();

  async function enTransaccion(fn) {
    const cliente = await pool.connect();
    try {
      await cliente.query('BEGIN');
      await fn(cliente);
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
    }
  }

  async function crearUsuario(cliente, rol, nombre = 'Persona de prueba') {
    const numero = `${prefijo}${String(siguienteUsuario++).padStart(3, '0')}`;
    const { rows } = await cliente.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', $1, $2, '1990-01-01', $3, 'hash-de-prueba', $4, $5)
       RETURNING id`,
      [
        numero,
        nombre,
        `citas-rutas-${numero}@example.test`,
        rol,
        rol === 'paciente' ? 'estudiante' : 'trabajador',
      ]
    );
    return rows[0].id;
  }

  async function crearProfesional(cliente, usuarioId) {
    return profesionalesRepository.crear(cliente, {
      usuario_id: usuarioId,
      especialidad: 'psicologia',
    });
  }

  function crearAplicacion(cliente) {
    return createApp({
      db: cliente,
      config,
      logger: { info: jest.fn(), error: jest.fn() },
    });
  }

  function tokenPara(usuarioId) {
    return jwt.sign({ sub: String(usuarioId) }, config.jwtSecret, { algorithm: 'HS256' });
  }

  function agendar(app, token, body) {
    return request(app)
      .post('/api/citas')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('crea una cita y no acepta titular, ejecutor ni origen no resueltos del cuerpo', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
        paciente_id: otroPacienteId,
        creada_por_id: otroPacienteId,
        origen: 'administrativa',
      });

      expect(respuesta.status).toBe(201);
      expect(respuesta.body.cita).toMatchObject({
        paciente_id: pacienteId,
        profesional_id: profesional.id,
        origen: 'autogestion',
        creada_por_id: pacienteId,
      });
    });
  });

  test('responde 400 cuando la franja no cumple las reglas de horario', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-06T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(400);
      expect(respuesta.body.error.codigo).toBe('FRANJA_INVALIDA');
    });
  });

  test('responde 401 sin sesión', async () => {
    await enTransaccion(async (cliente) => {
      const app = crearAplicacion(cliente);

      const respuesta = await request(app).post('/api/citas').send({});

      expect(respuesta.status).toBe(401);
      expect(respuesta.body.error.codigo).toBe('SESION_NO_VALIDA');
    });
  });

  test('responde 404 si el profesional está inactivo', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await cliente.query('UPDATE profesionales SET activo = FALSE WHERE id = $1', [profesional.id]);
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(404);
      expect(respuesta.body.error.codigo).toBe('PROFESIONAL_INACTIVO');
    });
  });

  test('responde 409 si la persona agenda una cita consigo misma como profesional', async () => {
    await enTransaccion(async (cliente) => {
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(profesionalUsuarioId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(409);
      expect(respuesta.body.error.codigo).toBe('TITULAR_ES_PROFESIONAL');
    });
  });

  test('responde 409 cuando una cita se cruza con otra activa', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await citasRepository.crear(cliente, {
        paciente_id: pacienteId,
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
        fin: '2026-12-07T11:00:00-05:00',
        origen: 'autogestion',
        creada_por_id: pacienteId,
      });
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(409);
      expect(respuesta.body.error.mensaje).toBe(
        'El profesional ya tiene una cita en ese horario. Elige otro horario.'
      );
    });
  });

  test('mapea a 409 el conflicto de exclusión de PostgreSQL', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await citasRepository.crear(cliente, {
        paciente_id: pacienteId,
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
        fin: '2026-12-07T11:00:00-05:00',
        origen: 'autogestion',
        creada_por_id: pacienteId,
      });
      jest.spyOn(citasRepository, 'listarActivasDelProfesional').mockResolvedValue([]);
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(409);
      expect(respuesta.body.error.mensaje).toBe(
        'El profesional ya tiene una cita en ese horario. Elige otro horario.'
      );
    });
  });
});
