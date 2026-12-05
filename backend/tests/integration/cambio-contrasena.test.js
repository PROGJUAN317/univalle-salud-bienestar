const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { env } = require('../../src/config/env');
const authRouter = require('../../src/routes/auth');
const { errorHandler } = require('../../src/middlewares/errors');
const { crearProtegida } = require('../../src/middlewares/protegida');
const { crearRepositorioUsuarios } = require('../../src/repositories/usuarios');

const SECRETO_PRUEBA = 'secreto-de-prueba-para-cambio-de-contrasena';
const CONTRASENA_ACTUAL = 'ClaveActual1';
const CONTRASENA_NUEVA = 'ClaveNueva2';
const hostsLocales = ['localhost', '127.0.0.1', '::1'];

function usaPostgresLocalDeCi() {
  if (process.env.CI !== 'true' || !env.databaseUrl) return false;

  try {
    const url = new URL(env.databaseUrl);
    return hostsLocales.includes(url.hostname) && url.pathname === '/univalle_test';
  } catch {
    return false;
  }
}

const ejecutarConBaseTemporal = usaPostgresLocalDeCi();
if (process.env.CI === 'true' && !ejecutarConBaseTemporal) {
  throw new Error(
    'La prueba de cambio de contraseña en CI requiere la base local temporal univalle_test.'
  );
}
const describeConBaseTemporal = ejecutarConBaseTemporal ? describe : describe.skip;

describeConBaseTemporal('PATCH /api/auth/contrasena', () => {
  let pool;
  const documentos = [];

  async function crearUsuario({ debeCambiarContrasena = true } = {}) {
    const numeroDocumento = crypto.randomBytes(10).toString('hex');
    const correo = `cambio-${numeroDocumento}@correounivalle.edu.co`;
    const contrasenaHash = await bcrypt.hash(CONTRASENA_ACTUAL, 4);
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo, debe_cambiar_contrasena
       ) VALUES ('CC', $1, 'Usuario Prueba', '1990-01-01', $2, $3, 'paciente', 'estudiante', $4)
       RETURNING id, tipo_documento, numero_documento`,
      [numeroDocumento, correo, contrasenaHash, debeCambiarContrasena]
    );
    const usuario = rows[0];
    documentos.push(usuario.numero_documento);
    return usuario;
  }

  function crearAplicacion(usuariosRepository, logger) {
    const config = { jwtSecret: SECRETO_PRUEBA };
    const app = express();
    app.use(express.json({ limit: '100kb' }));
    app.use((req, res, next) => {
      const inicio = Date.now();
      res.on('finish', () => {
        logger.info(
          {
            method: req.method,
            url: req.originalUrl,
            status: res.statusCode,
            ms: Date.now() - inicio,
          },
          'petición'
        );
      });
      next();
    });
    app.use(
      '/api/auth',
      authRouter({
        usuariosRepository,
        config,
        rateLimits: { ventanaMs: 15 * 60 * 1000, porIdentidad: 5, porIp: 30 },
      })
    );

    const protegida = crearProtegida({ usuariosRepository, config, logger });
    app.get('/ruta-de-prueba', ...protegida('citas:consultar'), (_req, res) => {
      res.status(200).json({ resultado: 'permitido' });
    });
    app.use(errorHandler({ logger }));
    return app;
  }

  function tokenPara(id) {
    return jwt.sign({ sub: String(id) }, SECRETO_PRUEBA, {
      algorithm: 'HS256',
      expiresIn: '8h',
    });
  }

  function crearLogger() {
    return { info: jest.fn(), error: jest.fn() };
  }

  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  }, 30000);

  afterAll(async () => {
    if (documentos.length) {
      await pool.query(
        'DELETE FROM usuarios WHERE tipo_documento = $1 AND numero_documento = ANY($2::text[])',
        ['CC', documentos]
      );
    }
    await pool.end();
  });

  test('permite /yo y el cambio; el mismo token queda desbloqueado', async () => {
    const usuario = await crearUsuario();
    const usuariosRepository = crearRepositorioUsuarios(pool);
    const logger = crearLogger();
    const app = crearAplicacion(usuariosRepository, logger);
    const token = tokenPara(usuario.id);
    const autorizacion = { Authorization: `Bearer ${token}` };

    const perfilAntes = await request(app).get('/api/auth/yo').set(autorizacion);
    expect(perfilAntes.status).toBe(200);
    expect(perfilAntes.body.usuario.debe_cambiar_contrasena).toBe(true);

    const bloqueada = await request(app).get('/ruta-de-prueba').set(autorizacion);
    expect(bloqueada.status).toBe(403);
    expect(bloqueada.body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');

    const respuesta = await request(app)
      .patch('/api/auth/contrasena')
      .set(autorizacion)
      .send({
        contrasena_actual: CONTRASENA_ACTUAL,
        contrasena_nueva: CONTRASENA_NUEVA,
      });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ mensaje: 'Contraseña actualizada.' });
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.headers['set-cookie']).toBeUndefined();
    expect(respuesta.text).not.toContain(CONTRASENA_ACTUAL);
    expect(respuesta.text).not.toContain(CONTRASENA_NUEVA);

    const { rows } = await pool.query(
      `SELECT contrasena_hash, debe_cambiar_contrasena
       FROM usuarios
       WHERE tipo_documento = $1 AND numero_documento = $2`,
      [usuario.tipo_documento, usuario.numero_documento]
    );
    expect(rows[0].debe_cambiar_contrasena).toBe(false);
    expect(rows[0].contrasena_hash).not.toBe(CONTRASENA_NUEVA);
    expect(await bcrypt.compare(CONTRASENA_NUEVA, rows[0].contrasena_hash)).toBe(true);
    expect(respuesta.text).not.toContain(rows[0].contrasena_hash);

    const perfilDespues = await request(app).get('/api/auth/yo').set(autorizacion);
    expect(perfilDespues.status).toBe(200);
    expect(perfilDespues.body.usuario.debe_cambiar_contrasena).toBe(false);

    const desbloqueada = await request(app).get('/ruta-de-prueba').set(autorizacion);
    expect(desbloqueada.status).toBe(200);
    expect(desbloqueada.body).toEqual({ resultado: 'permitido' });

    const registros = JSON.stringify([...logger.info.mock.calls, ...logger.error.mock.calls]);
    expect(registros).not.toContain(CONTRASENA_ACTUAL);
    expect(registros).not.toContain(CONTRASENA_NUEVA);
    expect(registros).not.toContain(rows[0].contrasena_hash);
  }, 30000);

  test('solo cuenta fallos de contraseña actual; el sexto produce 429', async () => {
    const usuario = await crearUsuario({ debeCambiarContrasena: false });
    const usuariosRepository = crearRepositorioUsuarios(pool);
    const logger = crearLogger();
    const app = crearAplicacion(usuariosRepository, logger);
    const autorizacion = { Authorization: `Bearer ${tokenPara(usuario.id)}` };
    const cambiar = (contrasena_actual, contrasena_nueva) =>
      request(app)
        .patch('/api/auth/contrasena')
        .set(autorizacion)
        .send({ contrasena_actual, contrasena_nueva });

    for (let intento = 0; intento < 5; intento += 1) {
      const politicaInvalida = await cambiar(CONTRASENA_ACTUAL, 'SinNumero');
      expect(politicaInvalida.status).toBe(400);
      expect(politicaInvalida.body.error.codigo).toBe('DATOS_INVALIDOS');

      const contrasenaRepetida = await cambiar(CONTRASENA_ACTUAL, CONTRASENA_ACTUAL);
      expect(contrasenaRepetida.status).toBe(400);
      expect(contrasenaRepetida.body.error.codigo).toBe('CONTRASENA_NUEVA_IGUAL');
    }

    for (let intento = 0; intento < 5; intento += 1) {
      const fallo = await cambiar('Incorrecta1', CONTRASENA_NUEVA);
      expect(fallo.status).toBe(400);
      expect(fallo.body.error.codigo).toBe('CONTRASENA_ACTUAL_INCORRECTA');
    }

    const sextoFallo = await cambiar('Incorrecta1', CONTRASENA_NUEVA);
    expect(sextoFallo.status).toBe(429);
    expect(sextoFallo.body).toEqual({
      error: {
        codigo: 'LIMITE_DE_CAMBIO_CONTRASENA',
        mensaje: 'Demasiados intentos. Intenta de nuevo más tarde.',
      },
    });
    expect(Number(sextoFallo.headers['retry-after'])).toBeGreaterThan(0);

    const registros = JSON.stringify([...logger.info.mock.calls, ...logger.error.mock.calls]);
    expect(registros).not.toContain(CONTRASENA_ACTUAL);
    expect(registros).not.toContain(CONTRASENA_NUEVA);
  }, 30000);
});
