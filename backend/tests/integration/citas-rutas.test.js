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

describeConBase('rutas de citas con PostgreSQL', () => {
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

  function consultar(app, token, ruta = '/api/citas') {
    return request(app)
      .get(ruta)
      .set('Authorization', `Bearer ${token}`);
  }

  async function crearCita(cliente, pacienteId, profesionalId, inicio) {
    const inicioUtc = new Date(inicio);
    return citasRepository.crear(cliente, {
      paciente_id: pacienteId,
      profesional_id: profesionalId,
      inicio,
      fin: new Date(inicioUtc.getTime() + 60 * 60 * 1000),
      origen: 'autogestion',
      creada_por_id: pacienteId,
    });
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

  test('el administrador agenda para un titular válido y recibe 404 si no existe o está inactivo', async () => {
    await enTransaccion(async (cliente) => {
      const administradorId = await crearUsuario(cliente, 'administrador');
      const titularId = await crearUsuario(cliente, 'paciente');
      const titularInactivoId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await cliente.query('UPDATE usuarios SET activo = FALSE WHERE id = $1', [titularInactivoId]);
      const app = crearAplicacion(cliente);
      const tokenAdmin = tokenPara(administradorId);

      const valida = await agendar(app, tokenAdmin, {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
        titular_id: titularId,
      });
      const inexistente = await agendar(app, tokenAdmin, {
        profesional_id: profesional.id,
        inicio: '2026-12-07T11:00:00-05:00',
        titular_id: '999999999999999999',
      });
      const inactivo = await agendar(app, tokenAdmin, {
        profesional_id: profesional.id,
        inicio: '2026-12-07T12:00:00-05:00',
        titular_id: titularInactivoId,
      });

      expect(valida.status).toBe(201);
      expect(valida.body.cita).toMatchObject({
        paciente_id: titularId,
        creada_por_id: administradorId,
        origen: 'administrativa',
      });
      expect(inexistente.status).toBe(404);
      expect(inexistente.body.error.codigo).toBe('TITULAR_NO_ENCONTRADO');
      expect(inactivo.status).toBe(404);
      expect(inactivo.body.error.codigo).toBe('TITULAR_NO_ENCONTRADO');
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

  test('el paciente lista solo sus citas y el administrador puede listar todas', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const administradorId = await crearUsuario(cliente, 'administrador');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await crearCita(cliente, pacienteId, profesional.id, '2026-12-07T10:00:00-05:00');
      await crearCita(cliente, otroPacienteId, profesional.id, '2026-12-07T11:00:00-05:00');
      const app = crearAplicacion(cliente);

      const propias = await consultar(app, tokenPara(pacienteId));
      const todas = await consultar(app, tokenPara(administradorId));

      expect(propias.status).toBe(200);
      expect(propias.body.citas).toHaveLength(1);
      expect(propias.body.citas[0].paciente_id).toBe(pacienteId);
      expect(todas.status).toBe(200);
      expect(todas.body.citas).toHaveLength(2);
    });
  });

  test('el profesional lista solo sus citas asignadas y sin sesión responde 401', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const otroProfesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const otroProfesional = await crearProfesional(cliente, otroProfesionalUsuarioId);
      await crearCita(cliente, pacienteId, profesional.id, '2026-12-07T10:00:00-05:00');
      await crearCita(cliente, pacienteId, otroProfesional.id, '2026-12-07T11:00:00-05:00');
      const app = crearAplicacion(cliente);

      const asignadas = await consultar(app, tokenPara(profesionalUsuarioId));
      const sinSesion = await request(app).get('/api/citas');

      expect(asignadas.status).toBe(200);
      expect(asignadas.body.citas).toHaveLength(1);
      expect(asignadas.body.citas[0].profesional_id).toBe(profesional.id);
      expect(sinSesion.status).toBe(401);
    });
  });

  test('el profesional lista y consulta sus citas como paciente además de las asignadas', async () => {
    await enTransaccion(async (cliente) => {
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const otroProfesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const otroProfesional = await crearProfesional(cliente, otroProfesionalUsuarioId);
      const citaComoPaciente = await crearCita(
        cliente,
        profesionalUsuarioId,
        otroProfesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const citaAsignada = await crearCita(
        cliente,
        otroPacienteId,
        profesional.id,
        '2026-12-07T11:00:00-05:00'
      );
      await crearCita(cliente, otroPacienteId, otroProfesional.id, '2026-12-07T12:00:00-05:00');
      const app = crearAplicacion(cliente);
      const token = tokenPara(profesionalUsuarioId);

      const listado = await consultar(app, token);
      const detalle = await consultar(app, token, `/api/citas/${citaComoPaciente.id}`);

      expect(listado.status).toBe(200);
      expect(listado.body.citas.map((cita) => cita.id)).toEqual([
        citaComoPaciente.id,
        citaAsignada.id,
      ]);
      expect(detalle.status).toBe(200);
      expect(detalle.body.cita.id).toBe(citaComoPaciente.id);
    });
  });

  test('filtra el listado por rango de inicio y rechaza un rango invertido', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await crearCita(cliente, pacienteId, profesional.id, '2026-12-07T10:00:00-05:00');
      await crearCita(cliente, pacienteId, profesional.id, '2026-12-07T11:00:00-05:00');
      const app = crearAplicacion(cliente);

      const filtradas = await request(app)
        .get('/api/citas')
        .query({ desde: '2026-12-07T15:00:00Z', hasta: '2026-12-07T15:59:59Z' })
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);
      const rangoInvalido = await request(app)
        .get('/api/citas')
        .query({ desde: '2026-12-07T16:00:00Z', hasta: '2026-12-07T15:00:00Z' })
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);

      expect(filtradas.status).toBe(200);
      expect(filtradas.body.citas).toHaveLength(1);
      expect(rangoInvalido.status).toBe(400);
    });
  });

  test('detalle: propia 200, ajena e inexistente 404, identificador inválido 400', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const propia = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const ajena = await crearCita(
        cliente,
        otroPacienteId,
        profesional.id,
        '2026-12-07T11:00:00-05:00'
      );
      const app = crearAplicacion(cliente);
      const token = tokenPara(pacienteId);

      const respuestaPropia = await consultar(app, token, `/api/citas/${propia.id}`);
      const respuestaAjena = await consultar(app, token, `/api/citas/${ajena.id}`);
      const inexistente = await consultar(app, token, '/api/citas/999999999999999999');
      const idInvalido = await consultar(app, token, '/api/citas/no-id');

      expect(respuestaPropia.status).toBe(200);
      expect(respuestaPropia.body.cita.id).toBe(propia.id);
      expect(respuestaAjena.status).toBe(404);
      expect(respuestaAjena.body.error.codigo).toBe('CITA_NO_ENCONTRADA');
      expect(inexistente.status).toBe(404);
      expect(idInvalido.status).toBe(400);
    });
  });

  test('el cronograma solo muestra las citas asignadas al profesional autenticado', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const otroProfesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const administradorId = await crearUsuario(cliente, 'administrador');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const otroProfesional = await crearProfesional(cliente, otroProfesionalUsuarioId);
      await crearCita(cliente, pacienteId, profesional.id, '2026-12-07T10:00:00-05:00');
      await crearCita(cliente, pacienteId, otroProfesional.id, '2026-12-07T11:00:00-05:00');
      const app = crearAplicacion(cliente);
      const listar = jest.spyOn(citasRepository, 'listar');

      const respuesta = await consultar(app, tokenPara(profesionalUsuarioId), '/api/cronograma');
      const paciente = await consultar(app, tokenPara(pacienteId), '/api/cronograma');
      const administrador = await consultar(app, tokenPara(administradorId), '/api/cronograma');
      const sinSesion = await request(app).get('/api/cronograma');

      expect(respuesta.status).toBe(200);
      expect(respuesta.body.citas).toHaveLength(1);
      expect(respuesta.body.citas[0].profesional_id).toBe(profesional.id);
      expect(listar).toHaveBeenCalledWith(cliente, { profesionalUsuarioId });
      expect(paciente.status).toBe(403);
      expect(administrador.status).toBe(403);
      expect(sinSesion.status).toBe(401);
    });
  });
});
