const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { env } = require('../../src/config/env');
const { autenticar } = require('../../src/middlewares/autenticar');
const { autorizar } = require('../../src/middlewares/autorizar');
const { crearRepositorioUsuarios } = require('../../src/repositories/usuarios');

const SECRETO_PRUEBA = 'secreto-de-prueba-para-autorizacion-de-roles';
const roles = ['paciente', 'profesional', 'administrador'];
const hostsLocales = ['localhost', '127.0.0.1', '::1'];

function usaPostgresLocalDeCi() {
  if (process.env.CI !== 'true' || !env.databaseUrl) return false;

  try {
    return hostsLocales.includes(new URL(env.databaseUrl).hostname);
  } catch {
    return false;
  }
}

const ejecutarConBaseTemporal = usaPostgresLocalDeCi();
if (process.env.CI === 'true' && !ejecutarConBaseTemporal) {
  throw new Error('La prueba de autorización en CI requiere PostgreSQL local temporal.');
}
const describeConBaseTemporal = ejecutarConBaseTemporal ? describe : describe.skip;

describeConBaseTemporal('Autorización con autenticación y PostgreSQL', () => {
  let pool;
  let app;
  let usuariosRepository;
  const documentos = [];
  const usuariosPorRol = new Map();
  const logger = { error: jest.fn() };

  async function crearUsuario(rol) {
    const numeroDocumento = crypto.randomBytes(8).toString('hex');
    const correo = `permiso-${numeroDocumento}@correounivalle.edu.co`;
    const vinculo = rol === 'paciente' ? 'estudiante' : 'trabajador';
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', $1, 'Usuario Prueba', '1990-01-01', $2, $3, $4, $5)
       RETURNING id`,
      [numeroDocumento, correo, '$2a$10$hashDePruebaNoEsUnaClaveReal', rol, vinculo]
    );
    documentos.push(numeroDocumento);
    return rows[0].id;
  }

  function tokenPara(id) {
    return jwt.sign({ sub: String(id) }, SECRETO_PRUEBA, {
      algorithm: 'HS256',
      expiresIn: '8h',
    });
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl });
    usuariosRepository = crearRepositorioUsuarios(pool);

    for (const rol of roles) {
      usuariosPorRol.set(rol, await crearUsuario(rol));
    }

    app = express();
    const autenticacion = autenticar({
      usuariosRepository,
      config: { jwtSecret: SECRETO_PRUEBA },
    });

    app.get(
      '/citas/consultar',
      autenticacion,
      autorizar('citas:consultar', logger),
      (req, res) => res.status(200).json({ rol: req.usuario.rol })
    );
    app.get(
      '/eventos/gestionar',
      autenticacion,
      autorizar('eventos:gestionar', logger),
      (_req, res) => res.status(200).json({ resultado: 'permitido' })
    );
    app.get(
      '/accion-no-configurada',
      autenticacion,
      autorizar('accion:no-configurada', logger),
      (_req, res) => res.status(200).json({ resultado: 'permitido' })
    );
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

  test.each(roles)('%s puede acceder a una acción común después de autenticarse', async (rol) => {
    const respuesta = await request(app)
      .get('/citas/consultar')
      .set('Authorization', `Bearer ${tokenPara(usuariosPorRol.get(rol))}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ rol });
  });

  test.each([
    ['paciente', 403],
    ['profesional', 403],
    ['administrador', 200],
  ])('%s obtiene el estado esperado para una acción administrativa', async (rol, status) => {
    const respuesta = await request(app)
      .get('/eventos/gestionar')
      .set('Authorization', `Bearer ${tokenPara(usuariosPorRol.get(rol))}`);

    expect(respuesta.status).toBe(status);
    if (status === 403) {
      expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
    }
  });

  test.each(roles)('%s recibe 403 para una acción no configurada', async (rol) => {
    const respuesta = await request(app)
      .get('/accion-no-configurada')
      .set('Authorization', `Bearer ${tokenPara(usuariosPorRol.get(rol))}`);

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
  });

  test('responde 401 si no se proporciona un token', async () => {
    const respuesta = await request(app).get('/citas/consultar');

    expect(respuesta.status).toBe(401);
    expect(respuesta.body.error.codigo).toBe('SESION_NO_VALIDA');
  });
});
