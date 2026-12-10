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
  jwtSecret: 'secreto-ficticio-para-consultas-de-prueba',
};
const hayBase = Boolean(env.databaseUrl);
if (process.env.CI && !hayBase) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de consulta de profesionales.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('consultas de profesionales por ruta con PostgreSQL', () => {
  let pool;
  let siguienteUsuario = 0;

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

  async function crearUsuario(cliente, rol, nombre) {
    const numero = `99000${String(siguienteUsuario++).padStart(6, '0')}`;
    const { rows } = await cliente.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', $1, $2, '1990-01-01', $3, 'hash-de-prueba', $4, $5)
       RETURNING id`,
      [
        numero,
        nombre,
        `consulta-${numero}@example.test`,
        rol,
        rol === 'paciente' ? 'estudiante' : 'trabajador',
      ]
    );
    return rows[0].id;
  }

  async function crearProfesional(cliente, nombre, especialidad = 'psicologia') {
    const usuarioId = await crearUsuario(cliente, 'profesional', nombre);
    const profesional = await profesionalesRepository.crear(cliente, {
      usuario_id: usuarioId,
      especialidad,
    });
    return profesional.id;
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

  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  test('devuelve especialidades y exige sesión', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente', 'Paciente de prueba');
      const app = crearAplicacion(cliente);

      const respuesta = await request(app)
        .get('/api/especialidades')
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);
      const sinSesion = await request(app).get('/api/especialidades');

      expect(respuesta.status).toBe(200);
      expect(respuesta.body).toEqual({
        especialidades: ['psicologia', 'odontologia'],
      });
      expect(sinSesion.status).toBe(401);
      expect(sinSesion.body.error.codigo).toBe('SESION_NO_VALIDA');
    });
  });

  test('lista profesionales activos por especialidad y exige sesión', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente', 'Paciente de prueba');
      const activoId = await crearProfesional(cliente, 'Profesional activo');
      const inactivoId = await crearProfesional(cliente, 'Profesional inactivo');
      await crearProfesional(cliente, 'Profesional de odontología', 'odontologia');
      await cliente.query('UPDATE profesionales SET activo = FALSE WHERE id = $1', [inactivoId]);
      const app = crearAplicacion(cliente);

      const respuesta = await request(app)
        .get('/api/profesionales?especialidad=psicologia')
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);
      const sinSesion = await request(app).get('/api/profesionales');

      expect(respuesta.status).toBe(200);
      expect(respuesta.body.profesionales).toEqual([{
        id: activoId,
        nombre_completo: 'Profesional activo',
        especialidad: 'psicologia',
      }]);
      expect(sinSesion.status).toBe(401);
    });
  });

  test('devuelve horarios libres, valida fecha y profesional, y respeta cancelaciones', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente', 'Paciente de prueba');
      const profesionalId = await crearProfesional(cliente, 'Profesional de prueba');
      const inactivoId = await crearProfesional(cliente, 'Profesional inactivo');
      await cliente.query('UPDATE profesionales SET activo = FALSE WHERE id = $1', [inactivoId]);
      const app = crearAplicacion(cliente);
      const ruta = `/api/profesionales/${profesionalId}/disponibilidad`;
      const consultar = (fecha) => request(app)
        .get(`${ruta}?fecha=${fecha}`)
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);

      const sinSesion = await request(app).get(`${ruta}?fecha=2026-12-07`);
      const libre = await consultar('2026-12-07');
      expect(sinSesion.status).toBe(401);
      expect(libre.status).toBe(200);
      expect(libre.body.horarios).toHaveLength(10);

      const cita = await citasRepository.crear(cliente, {
        paciente_id: pacienteId,
        profesional_id: profesionalId,
        inicio: '2026-12-07T10:00:00-05:00',
        fin: '2026-12-07T11:00:00-05:00',
        motivo: null,
        origen: 'autogestion',
        creada_por_id: pacienteId,
      });
      const ocupada = await consultar('2026-12-07');
      expect(ocupada.body.horarios).toHaveLength(9);
      expect(ocupada.body.horarios).not.toContain('10:00');

      await citasRepository.cancelar(cliente, {
        id: cita.id,
        cancelada_por_id: pacienteId,
        motivo_cancelacion: 'Cancelación para la prueba',
      });
      const cancelada = await consultar('2026-12-07');
      expect(cancelada.body.horarios).toHaveLength(10);

      const domingo = await consultar('2026-12-06');
      const fechaInvalida = await consultar('2026-02-30');
      const idInvalido = await request(app)
        .get('/api/profesionales/no-id/disponibilidad?fecha=2026-12-07')
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);
      const inexistente = await request(app)
        .get('/api/profesionales/999999999/disponibilidad?fecha=2026-12-07')
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);
      const inactivo = await request(app)
        .get(`/api/profesionales/${inactivoId}/disponibilidad?fecha=2026-12-07`)
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);

      expect(domingo.body.horarios).toEqual([]);
      expect(fechaInvalida.status).toBe(400);
      expect(fechaInvalida.body.error.codigo).toBe('DATOS_INVALIDOS');
      expect(idInvalido.status).toBe(400);
      expect(inexistente.status).toBe(404);
      expect(inexistente.body.error.codigo).toBe('PROFESIONAL_NO_ENCONTRADO');
      expect(inactivo.status).toBe(404);
    });
  });
});
