const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');

const SECRETO_PRUEBA = 'secreto-ficticio-para-pruebas-de-autenticacion';
const CONTRASENA_VALIDA = 'ClaveValida9';
const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de autenticación.');
}
const describeConBase = hayBase ? describe : describe.skip;

function crearLogger() {
  return { info: jest.fn(), error: jest.fn() };
}

function crearApp(db, {
  logger = crearLogger(),
  authRateLimits = {},
  trustProxyHops = 0,
} = {}) {
  return {
    app: createApp({
      db,
      config: {
        nodeEnv: 'test',
        jwtSecret: SECRETO_PRUEBA,
        trustProxyHops,
      },
      logger,
      authRateLimits,
    }),
    logger,
  };
}

describeConBase('POST /api/auth/login', () => {
  let pool;
  const usuariosPrueba = [];
  let usuarioActivo;
  let usuarioInactivo;

  async function crearUsuario({ activo }) {
    const numeroDocumento = crypto.randomBytes(8).toString('hex');
    const correo = `login-${numeroDocumento}@correounivalle.edu.co`;
    const hash = await bcrypt.hash(CONTRASENA_VALIDA, 12);
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo, activo
       ) VALUES ('CC', $1, 'Usuario Prueba', '1990-01-01', $2, $3, 'paciente', 'estudiante', $4)
       RETURNING id, tipo_documento, numero_documento, correo`,
      [numeroDocumento, correo, hash, activo]
    );
    const usuario = { ...rows[0], contrasena: CONTRASENA_VALIDA };
    usuariosPrueba.push(usuario);
    return usuario;
  }

  function credenciales(usuario, contrasena = usuario.contrasena) {
    return {
      tipo_documento: usuario.tipo_documento,
      numero_documento: usuario.numero_documento,
      contrasena,
    };
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl });
    usuarioActivo = await crearUsuario({ activo: true });
    usuarioInactivo = await crearUsuario({ activo: false });
  }, 30000);

  afterAll(async () => {
    if (usuariosPrueba.length) {
      await pool.query(
        'DELETE FROM usuarios WHERE tipo_documento = $1 AND numero_documento = ANY($2::text[])',
        ['CC', usuariosPrueba.map((usuario) => usuario.numero_documento)]
      );
    }
    await pool.end();
  });

  test('inicia sesión y devuelve solo el JWT con caché desactivada', async () => {
    const { app, logger } = crearApp(pool);
    const datos = credenciales(usuarioActivo);
    const respuesta = await request(app).post('/api/auth/login').send(datos);

    expect(respuesta.status).toBe(200);
    expect(Object.keys(respuesta.body)).toEqual(['token']);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.headers['set-cookie']).toBeUndefined();
    expect(respuesta.text).not.toContain(usuarioActivo.numero_documento);
    expect(respuesta.text).not.toContain(usuarioActivo.correo);
    expect(respuesta.text).not.toContain(usuarioActivo.contrasena);

    const payload = jwt.verify(respuesta.body.token, SECRETO_PRUEBA, {
      algorithms: ['HS256'],
    });
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'sub']);
    expect(payload.sub).toBe(String(usuarioActivo.id));
    expect(payload.exp - payload.iat).toBe(8 * 60 * 60);
    expect(JSON.stringify(payload)).not.toContain('contrasena_hash');
    expect(JSON.stringify(payload)).not.toContain(usuarioActivo.correo);
    expect(JSON.stringify(payload)).not.toContain(usuarioActivo.numero_documento);

    const registros = JSON.stringify([...logger.info.mock.calls, ...logger.error.mock.calls]);
    expect(registros).not.toContain(usuarioActivo.numero_documento);
    expect(registros).not.toContain(usuarioActivo.contrasena);
  });

  test('devuelve 400 con detalles cuando faltan credenciales', async () => {
    const { app } = crearApp(pool);
    const respuesta = await request(app).post('/api/auth/login').send({});

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.codigo).toBe('DATOS_INVALIDOS');
    expect(respuesta.body.error.detalles.map((detalle) => detalle.campo)).toEqual(
      expect.arrayContaining(['tipo_documento', 'numero_documento', 'contrasena'])
    );
  });

  test('documento inexistente, contraseña incorrecta y cuenta inactiva tienen la misma respuesta', async () => {
    const { app } = crearApp(pool);
    const documentoInexistente = {
      tipo_documento: 'CC',
      numero_documento: crypto.randomBytes(8).toString('hex'),
      contrasena: CONTRASENA_VALIDA,
    };
    const respuestas = await Promise.all([
      request(app).post('/api/auth/login').send(documentoInexistente),
      request(app)
        .post('/api/auth/login')
        .send(credenciales(usuarioActivo, 'ClaveIncorrecta9')),
      request(app).post('/api/auth/login').send(credenciales(usuarioInactivo)),
    ]);

    expect(respuestas.map((respuesta) => respuesta.status)).toEqual([401, 401, 401]);
    expect(respuestas[1].body).toEqual(respuestas[0].body);
    expect(respuestas[2].body).toEqual(respuestas[0].body);
    expect(respuestas[0].body).toEqual({
      error: {
        codigo: 'CREDENCIALES_INVALIDAS',
        mensaje: 'Documento o contraseña incorrectos.',
      },
    });
  });

  test('los éxitos no cuentan; el sexto fallo y la contraseña correcta quedan bloqueados', async () => {
    const { app } = crearApp(pool);
    const datosCorrectos = credenciales(usuarioActivo);
    const datosIncorrectos = credenciales(usuarioActivo, 'ClaveIncorrecta9');

    for (let intento = 0; intento < 4; intento += 1) {
      const respuesta = await request(app).post('/api/auth/login').send(datosIncorrectos);
      expect(respuesta.status).toBe(401);
    }

    const exito = await request(app).post('/api/auth/login').send(datosCorrectos);
    expect(exito.status).toBe(200);

    const quintoFallo = await request(app).post('/api/auth/login').send(datosIncorrectos);
    expect(quintoFallo.status).toBe(401);

    const sextoFallo = await request(app).post('/api/auth/login').send(datosIncorrectos);
    const intentoCorrectoBloqueado = await request(app)
      .post('/api/auth/login')
      .send(datosCorrectos);

    expect(sextoFallo.status).toBe(429);
    expect(sextoFallo.body).toEqual({
      error: {
        codigo: 'LIMITE_DE_LOGIN',
        mensaje: 'Demasiados intentos. Intenta de nuevo en unos minutos.',
      },
    });
    expect(Number(sextoFallo.headers['retry-after'])).toBeGreaterThan(0);
    expect(intentoCorrectoBloqueado.status).toBe(429);
    expect(intentoCorrectoBloqueado.body).toEqual(sextoFallo.body);
  });

  test('el límite por IP agrupa documentos distintos y permite reducir sus valores en pruebas', async () => {
    const { app } = crearApp(pool, {
      authRateLimits: { ventanaMs: 15 * 60 * 1000, porIdentidad: 5, porIp: 2 },
    });
    const respuestas = [];

    for (let intento = 0; intento < 3; intento += 1) {
      respuestas.push(
        await request(app)
          .post('/api/auth/login')
          .send({
            tipo_documento: 'CC',
            numero_documento: crypto.randomBytes(8).toString('hex'),
            contrasena: CONTRASENA_VALIDA,
          })
      );
    }

    expect(respuestas[0].status).toBe(401);
    expect(respuestas[1].status).toBe(401);
    expect(respuestas[2].status).toBe(429);
    expect(respuestas[2].body).toEqual({
      error: {
        codigo: 'LIMITE_DE_LOGIN',
        mensaje: 'Demasiados intentos. Intenta de nuevo en unos minutos.',
      },
    });
    expect(Number(respuestas[2].headers['retry-after'])).toBeGreaterThan(0);
  });

  test('normaliza mayúsculas y espacios al construir la clave por identidad', async () => {
    const { app } = crearApp(pool, {
      authRateLimits: { ventanaMs: 15 * 60 * 1000, porIdentidad: 1, porIp: 30 },
    });
    const numeroDocumento = crypto.randomBytes(8).toString('hex');
    const credencialesBase = {
      tipo_documento: 'CC',
      contrasena: CONTRASENA_VALIDA,
    };
    const primera = await request(app)
      .post('/api/auth/login')
      .send({ ...credencialesBase, numero_documento: ` ${numeroDocumento} ` });
    const segunda = await request(app)
      .post('/api/auth/login')
      .send({ ...credencialesBase, numero_documento: numeroDocumento.toUpperCase() });

    expect(primera.status).toBe(400);
    expect(segunda.status).toBe(429);
  });

  test('trust proxy está desactivado por defecto y solo se activa con saltos configurados', () => {
    const { app } = crearApp(pool);
    const { app: appConProxy } = crearApp(pool, { trustProxyHops: 1 });

    expect(app.get('trust proxy')).toBe(false);
    expect(appConProxy.get('trust proxy')).toBe(1);
  });

  test('cada aplicación tiene contadores de intentos independientes', async () => {
    const primera = crearApp(pool, {
      authRateLimits: { ventanaMs: 15 * 60 * 1000, porIdentidad: 1, porIp: 30 },
    });
    const segunda = crearApp(pool, {
      authRateLimits: { ventanaMs: 15 * 60 * 1000, porIdentidad: 1, porIp: 30 },
    });
    const datosIncorrectos = credenciales(usuarioActivo, 'ClaveIncorrecta9');

    const primerFallo = await request(primera.app).post('/api/auth/login').send(datosIncorrectos);
    const bloqueado = await request(primera.app).post('/api/auth/login').send(datosIncorrectos);
    const falloEnSegundaApp = await request(segunda.app)
      .post('/api/auth/login')
      .send(datosIncorrectos);

    expect(primerFallo.status).toBe(401);
    expect(bloqueado.status).toBe(429);
    expect(falloEnSegundaApp.status).toBe(401);
  });
});
