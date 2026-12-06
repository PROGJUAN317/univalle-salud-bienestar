const crypto = require('node:crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { Writable } = require('node:stream');
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');
const { errorHandler } = require('../../src/middlewares/errors');
const { crearProtegida } = require('../../src/middlewares/protegida');
const { crearRepositorioUsuarios } = require('../../src/repositories/usuarios');
const { crearServicioProfesionales } = require('../../src/services/profesionales');
const authRouter = require('../../src/routes/auth');
const { crearLogger } = require('../../src/config/logger');

const SECRETO_PRUEBA = 'secreto-ficticio-para-pruebas-de-profesionales';
const CONTRASENA_ADMIN = 'ClaveAdminPrueba9';
const CONTRASENA_NUEVA = 'ClaveNuevaProfesional9';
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
    'Las pruebas de profesionales en CI requieren la base local temporal univalle_test.'
  );
}
const describeConBaseTemporal = ejecutarConBaseTemporal ? describe : describe.skip;

const config = {
  nodeEnv: 'test',
  jwtSecret: SECRETO_PRUEBA,
  trustProxyHops: 0,
};

function crearDatosProfesional() {
  const identificador = crypto.randomBytes(8).toString('hex');
  return {
    tipo_documento: 'CC',
    numero_documento: identificador,
    nombre_completo: `Profesional Prueba ${identificador}`,
    correo: `profesional-${identificador}@correounivalle.edu.co`,
    fecha_nacimiento: '1990-01-01',
    especialidad: 'psicologia',
  };
}

function crearLoggerPrueba() {
  return { info: jest.fn(), error: jest.fn() };
}

function crearAplicacion(db, { logger = crearLoggerPrueba(), servicioProfesionales } = {}) {
  return {
    app: createApp({
      db,
      config,
      logger,
      ...(servicioProfesionales ? { servicioProfesionales } : {}),
    }),
    logger,
  };
}

function tokenPara(usuarioId) {
  return jwt.sign({ sub: String(usuarioId) }, SECRETO_PRUEBA, {
    algorithm: 'HS256',
    expiresIn: '8h',
  });
}

function crearDestinoCapturable() {
  let salida = '';
  const destino = new Writable({
    write(fragmento, _codificacion, continuar) {
      salida += fragmento.toString();
      continuar();
    },
  });

  return { destino, leer: () => salida };
}

function vaciarLogger(logger) {
  return new Promise((resolve, reject) => {
    logger.flush((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

describeConBaseTemporal('POST /api/profesionales con PostgreSQL temporal', () => {
  let pool;
  const documentos = new Set();

  async function crearUsuario({
    rol,
    debeCambiarContrasena = false,
    contrasena = CONTRASENA_ADMIN,
  }) {
    const datos = crearDatosProfesional();
    documentos.add(datos.numero_documento);
    const contrasenaHash = await bcrypt.hash(contrasena, 4);
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo, debe_cambiar_contrasena
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, tipo_documento, numero_documento, correo`,
      [
        datos.tipo_documento,
        datos.numero_documento,
        datos.nombre_completo,
        datos.fecha_nacimiento,
        datos.correo,
        contrasenaHash,
        rol,
        rol === 'paciente' ? 'estudiante' : 'trabajador',
        debeCambiarContrasena,
      ]
    );
    const usuario = rows[0];

    if (rol === 'profesional') {
      await pool.query(
        'INSERT INTO profesionales (usuario_id, especialidad) VALUES ($1, $2)',
        [usuario.id, 'odontologia']
      );
    }

    return usuario;
  }

  async function insertarProfesional(app, token, datos, camposAdicionales = {}) {
    return request(app)
      .post('/api/profesionales')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...datos, ...camposAdicionales });
  }

  function crearAppDeAutenticacionConRutaProtegida(logger) {
    const usuariosRepository = crearRepositorioUsuarios(pool);
    const app = express();
    app.use(express.json());
    app.use(
      '/api/auth',
      authRouter({
        usuariosRepository,
        config,
        rateLimits: { ventanaMs: 15 * 60 * 1000, porIdentidad: 5, porIp: 30 },
      })
    );

    const protegida = crearProtegida({ usuariosRepository, config, logger });
    app.get('/ruta-protegida-de-prueba', ...protegida('perfil:propio'), (_req, res) => {
      res.status(200).json({ resultado: 'permitido' });
    });
    app.use(errorHandler({ logger }));
    return app;
  }

  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  }, 30000);

  afterAll(async () => {
    if (!pool) return;

    try {
      const numeros = [...documentos];
      if (numeros.length) {
        await pool.query(
          `DELETE FROM profesionales p
           USING usuarios u
           WHERE p.usuario_id = u.id
             AND u.tipo_documento = 'CC'
             AND u.numero_documento = ANY($1::text[])`,
          [numeros]
        );
        await pool.query(
          `DELETE FROM usuarios
           WHERE tipo_documento = 'CC' AND numero_documento = ANY($1::text[])`,
          [numeros]
        );
      }
    } finally {
      await pool.end();
    }
  });

  test('el administrador crea un profesional, ignora el rol recibido y no expone el hash ni la contraseña en logs', async () => {
    const administrador = await crearUsuario({ rol: 'administrador' });
    const datos = crearDatosProfesional();
    documentos.add(datos.numero_documento);
    const destino = crearDestinoCapturable();
    const logger = crearLogger({ level: 'info', destino: destino.destino });
    const { app } = crearAplicacion(pool, { logger });
    const respuesta = await insertarProfesional(
      app,
      tokenPara(administrador.id),
      datos,
      {
        rol: 'administrador',
        vinculo: 'estudiante',
        contrasena: 'NoUsarEsta123',
        activo: false,
      }
    );

    expect(respuesta.status).toBe(201);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(Object.keys(respuesta.body).sort()).toEqual([
      'contrasena_temporal',
      'profesional',
    ]);
    expect(Object.keys(respuesta.body.profesional).sort()).toEqual([
      'especialidad',
      'id',
      'nombre_completo',
      'usuario_id',
    ]);
    expect(respuesta.body.profesional).toMatchObject({
      nombre_completo: datos.nombre_completo,
      especialidad: datos.especialidad,
    });

    const { rows } = await pool.query(
      `SELECT u.id, u.rol, u.vinculo, u.activo, u.debe_cambiar_contrasena,
              u.contrasena_hash, p.id AS profesional_id, p.especialidad
       FROM usuarios u
       JOIN profesionales p ON p.usuario_id = u.id
       WHERE u.tipo_documento = $1 AND u.numero_documento = $2`,
      [datos.tipo_documento, datos.numero_documento]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      rol: 'profesional',
      vinculo: 'trabajador',
      activo: true,
      debe_cambiar_contrasena: true,
      especialidad: datos.especialidad,
    });
    expect(respuesta.body.profesional).toEqual({
      id: rows[0].profesional_id,
      usuario_id: rows[0].id,
      nombre_completo: datos.nombre_completo,
      especialidad: datos.especialidad,
    });
    expect(respuesta.text).not.toContain(rows[0].contrasena_hash);
    expect(await bcrypt.compare(respuesta.body.contrasena_temporal, rows[0].contrasena_hash))
      .toBe(true);

    await vaciarLogger(logger);
    expect(destino.leer()).not.toContain(respuesta.body.contrasena_temporal);
    expect(destino.leer()).not.toContain(rows[0].contrasena_hash);
  }, 30000);

  test('rechaza sin token, a paciente y profesional, y al administrador con cambio pendiente', async () => {
    const paciente = await crearUsuario({ rol: 'paciente' });
    const profesional = await crearUsuario({ rol: 'profesional' });
    const administradorPendiente = await crearUsuario({
      rol: 'administrador',
      debeCambiarContrasena: true,
    });
    const servicioProfesionales = { crearProfesional: jest.fn() };
    const { app } = crearAplicacion(pool, { servicioProfesionales });
    const datos = crearDatosProfesional();

    const sinToken = await request(app).post('/api/profesionales').send(datos);
    const respuestas = await Promise.all([
      insertarProfesional(app, tokenPara(paciente.id), datos),
      insertarProfesional(app, tokenPara(profesional.id), datos),
      insertarProfesional(app, tokenPara(administradorPendiente.id), datos),
    ]);

    expect(sinToken.status).toBe(401);
    expect(respuestas.slice(0, 2).map((respuesta) => respuesta.status)).toEqual([403, 403]);
    expect(respuestas[2].status).toBe(403);
    expect(respuestas[2].body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
    expect(servicioProfesionales.crearProfesional).not.toHaveBeenCalled();
  });

  test.each(['numero_documento', 'correo'])(
    'responde CUENTA_EXISTENTE cuando se repite %s',
    async (campo) => {
      const administrador = await crearUsuario({ rol: 'administrador' });
      const existente = await crearUsuario({ rol: 'paciente' });
      const datos = crearDatosProfesional();
      datos[campo] = existente[campo];
      const { app } = crearAplicacion(pool);

      const respuesta = await insertarProfesional(app, tokenPara(administrador.id), datos);

      expect(respuesta.status).toBe(409);
      expect(respuesta.body.error).toEqual({
        codigo: 'CUENTA_EXISTENTE',
        mensaje:
          'Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión.',
      });
    }
  );

  test('revierte el usuario si falla el INSERT de profesionales', async () => {
    const administrador = await crearUsuario({ rol: 'administrador' });
    const datos = crearDatosProfesional();
    documentos.add(datos.numero_documento);
    const servicioProfesionales = crearServicioProfesionales({
      db: pool,
      profesionalesRepository: {
        crear: (cliente, profesional) =>
          cliente.query(
            'INSERT INTO profesionales (usuario_id, especialidad) VALUES ($1, $2)',
            [profesional.usuario_id, 'medicina']
          ),
      },
    });
    const { app } = crearAplicacion(pool, { servicioProfesionales });

    const respuesta = await insertarProfesional(app, tokenPara(administrador.id), datos);
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM usuarios
       WHERE tipo_documento = $1 AND numero_documento = $2`,
      [datos.tipo_documento, datos.numero_documento]
    );

    expect(respuesta.status).toBe(500);
    expect(rows[0].total).toBe(0);
  }, 30000);

  test('la contraseña temporal permite iniciar sesión, cambiarla y desbloquear una ruta protegida', async () => {
    const administrador = await crearUsuario({ rol: 'administrador' });
    const datos = crearDatosProfesional();
    documentos.add(datos.numero_documento);
    const logger = crearLoggerPrueba();
    const { app } = crearAplicacion(pool, { logger });
    const creada = await insertarProfesional(app, tokenPara(administrador.id), datos);
    const contrasenaTemporal = creada.body.contrasena_temporal;

    const login = await request(app).post('/api/auth/login').send({
      tipo_documento: datos.tipo_documento,
      numero_documento: datos.numero_documento,
      contrasena: contrasenaTemporal,
    });
    expect(login.status).toBe(200);
    const autorizacion = { Authorization: `Bearer ${login.body.token}` };

    const perfil = await request(app).get('/api/auth/yo').set(autorizacion);
    expect(perfil.status).toBe(200);
    expect(perfil.body.usuario).toMatchObject({
      rol: 'profesional',
      debe_cambiar_contrasena: true,
    });

    const appConRutaPrueba = crearAppDeAutenticacionConRutaProtegida(logger);
    const bloqueada = await request(appConRutaPrueba)
      .get('/ruta-protegida-de-prueba')
      .set(autorizacion);
    expect(bloqueada.status).toBe(403);
    expect(bloqueada.body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');

    const cambio = await request(app).patch('/api/auth/contrasena').set(autorizacion).send({
      contrasena_actual: contrasenaTemporal,
      contrasena_nueva: CONTRASENA_NUEVA,
    });
    expect(cambio.status).toBe(200);

    const desbloqueada = await request(appConRutaPrueba)
      .get('/ruta-protegida-de-prueba')
      .set(autorizacion);
    expect(desbloqueada.status).toBe(200);
    expect(desbloqueada.body).toEqual({ resultado: 'permitido' });

    const registros = JSON.stringify([...logger.info.mock.calls, ...logger.error.mock.calls]);
    expect(registros).not.toContain(contrasenaTemporal);
    expect(registros).not.toContain(CONTRASENA_NUEVA);
  }, 30000);
});
