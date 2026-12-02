const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');

const SECRETO_PRUEBA = 'secreto-ficticio-para-pruebas-de-autenticacion';
const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de autenticación.');
}
const describeConBase = hayBase ? describe : describe.skip;

function crearLogger() {
  return { info: jest.fn(), error: jest.fn() };
}

function crearApp(db, logger = crearLogger()) {
  return {
    app: createApp({
      db,
      config: {
        nodeEnv: 'test',
        jwtSecret: SECRETO_PRUEBA,
        trustProxyHops: 0,
      },
      logger,
    }),
    logger,
  };
}

function crearToken(sub, opciones = {}) {
  return jwt.sign({ sub: String(sub) }, SECRETO_PRUEBA, {
    algorithm: 'HS256',
    expiresIn: '8h',
    ...opciones,
  });
}

describeConBase('GET /api/auth/yo', () => {
  let pool;
  const usuariosPrueba = [];
  let usuarioActivo;
  let usuarioCambioContrasena;
  let usuarioInactivo;

  async function crearUsuario({ activo, debeCambiarContrasena = false }) {
    const numeroDocumento = crypto.randomBytes(8).toString('hex');
    const correo = `perfil-${numeroDocumento}@correounivalle.edu.co`;
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo, activo, debe_cambiar_contrasena
       ) VALUES ('CC', $1, 'Usuario Prueba', '1990-01-01', $2, 'hash-interno', 'paciente',
                 'estudiante', $3, $4)
       RETURNING id, tipo_documento, numero_documento, correo`,
      [numeroDocumento, correo, activo, debeCambiarContrasena]
    );
    usuariosPrueba.push(numeroDocumento);
    return rows[0];
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl });
    usuarioActivo = await crearUsuario({ activo: true });
    usuarioCambioContrasena = await crearUsuario({
      activo: true,
      debeCambiarContrasena: true,
    });
    usuarioInactivo = await crearUsuario({ activo: false });
  }, 30000);

  afterAll(async () => {
    if (usuariosPrueba.length) {
      await pool.query(
        'DELETE FROM usuarios WHERE tipo_documento = $1 AND numero_documento = ANY($2::text[])',
        ['CC', usuariosPrueba]
      );
    }
    await pool.end();
  });

  test('devuelve exactamente el perfil público de ocho campos y no registra el token', async () => {
    const { app, logger } = crearApp(pool);
    const token = crearToken(usuarioActivo.id);
    const respuesta = await request(app)
      .get('/api/auth/yo')
      .set('Authorization', `Bearer ${token}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(Object.keys(respuesta.body)).toEqual(['usuario']);
    expect(Object.keys(respuesta.body.usuario)).toEqual([
      'id',
      'nombre_completo',
      'correo',
      'tipo_documento',
      'numero_documento',
      'rol',
      'vinculo',
      'debe_cambiar_contrasena',
    ]);
    expect(respuesta.body.usuario).toEqual({
      id: usuarioActivo.id,
      nombre_completo: 'Usuario Prueba',
      correo: usuarioActivo.correo,
      tipo_documento: 'CC',
      numero_documento: usuarioActivo.numero_documento,
      rol: 'paciente',
      vinculo: 'estudiante',
      debe_cambiar_contrasena: false,
    });
    expect(respuesta.text).not.toContain('contrasena_hash');
    expect(respuesta.text).not.toContain('hash-interno');
    expect(respuesta.text).not.toContain('fecha_nacimiento');
    expect(respuesta.text).not.toContain('activo');
    expect(respuesta.text).not.toContain('creado_en');
    expect(respuesta.text).not.toContain('telefono');

    const registros = JSON.stringify([...logger.info.mock.calls, ...logger.error.mock.calls]);
    expect(registros).not.toContain(token);
  });

  test('permite consultar el perfil cuando debe_cambiar_contrasena es true', async () => {
    const { app } = crearApp(pool);
    const respuesta = await request(app)
      .get('/api/auth/yo')
      .set('Authorization', `Bearer ${crearToken(usuarioCambioContrasena.id)}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.usuario.debe_cambiar_contrasena).toBe(true);
  });

  test('refleja el rol actualizado en la base con el mismo token', async () => {
    const { app } = crearApp(pool);
    const token = crearToken(usuarioActivo.id);

    await pool.query('UPDATE usuarios SET rol = $1 WHERE id = $2', [
      'profesional',
      usuarioActivo.id,
    ]);
    const respuesta = await request(app)
      .get('/api/auth/yo')
      .set('Authorization', `Bearer ${token}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.usuario.rol).toBe('profesional');
  });

  test('rechaza tokens ausentes, Basic, mal formados, firma errónea, alg none y HS512 con el mismo cuerpo', async () => {
    const { app } = crearApp(pool);
    const tokenFirmaErronea = jwt.sign(
      { sub: String(usuarioActivo.id) },
      'otro-secreto-de-prueba',
      { algorithm: 'HS256', expiresIn: '8h' }
    );
    const tokenHs512 = jwt.sign(
      { sub: String(usuarioActivo.id) },
      SECRETO_PRUEBA,
      { algorithm: 'HS512', expiresIn: '8h' }
    );
    const encabezadoSinFirma = Buffer.from(
      JSON.stringify({ alg: 'none', typ: 'JWT' })
    ).toString('base64url');
    const payloadSinFirma = Buffer.from(
      JSON.stringify({ sub: String(usuarioActivo.id) })
    ).toString('base64url');
    const tokenSinFirma = `${encabezadoSinFirma}.${payloadSinFirma}.`;
    const respuestas = await Promise.all([
      request(app).get('/api/auth/yo'),
      request(app).get('/api/auth/yo').set('Authorization', 'Basic token'),
      request(app).get('/api/auth/yo').set('Authorization', 'Bearer no-es-un-jwt'),
      request(app).get('/api/auth/yo').set('Authorization', `Bearer ${tokenFirmaErronea}`),
      request(app).get('/api/auth/yo').set('Authorization', `Bearer ${tokenSinFirma}`),
      request(app).get('/api/auth/yo').set('Authorization', `Bearer ${tokenHs512}`),
    ]);
    const cuerpoEsperado = {
      error: {
        codigo: 'SESION_NO_VALIDA',
        mensaje: 'Sesión no válida. Inicia sesión de nuevo.',
      },
    };

    for (const respuesta of respuestas) {
      expect(respuesta.status).toBe(401);
      expect(respuesta.body).toEqual(cuerpoEsperado);
    }
  });

  test('responde SESION_EXPIRADA para un token vencido', async () => {
    const { app } = crearApp(pool);
    const token = crearToken(usuarioActivo.id, { expiresIn: -1 });
    const respuesta = await request(app)
      .get('/api/auth/yo')
      .set('Authorization', `Bearer ${token}`);

    expect(respuesta.status).toBe(401);
    expect(respuesta.body).toEqual({
      error: {
        codigo: 'SESION_EXPIRADA',
        mensaje: 'Sesión no válida. Inicia sesión de nuevo.',
      },
    });
  });

  test('rechaza igual usuarios inexistentes e inactivos aunque el token esté vigente', async () => {
    const { app } = crearApp(pool);
    const usuarioInexistenteId = '999999999999999';
    const respuestas = await Promise.all([
      request(app)
        .get('/api/auth/yo')
        .set('Authorization', `Bearer ${crearToken(usuarioInexistenteId)}`),
      request(app)
        .get('/api/auth/yo')
        .set('Authorization', `Bearer ${crearToken(usuarioInactivo.id)}`),
    ]);
    const cuerpoEsperado = {
      error: {
        codigo: 'SESION_NO_VALIDA',
        mensaje: 'Sesión no válida. Inicia sesión de nuevo.',
      },
    };

    expect(respuestas[0].status).toBe(401);
    expect(respuestas[1].status).toBe(401);
    expect(respuestas[0].body).toEqual(cuerpoEsperado);
    expect(respuestas[1].body).toEqual(cuerpoEsperado);
  });
});
