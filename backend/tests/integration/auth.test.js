const crypto = require('crypto');
const { Pool } = require('pg');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');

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
    app: createApp({ db, config: { nodeEnv: 'test' }, logger }),
    logger,
  };
}

function crearDatosRegistro(documentos) {
  const numeroDocumento = crypto.randomBytes(8).toString('hex');
  documentos.push(numeroDocumento);
  return {
    tipo_documento: 'CC',
    numero_documento: numeroDocumento,
    nombre_completo: `Usuario Prueba ${numeroDocumento}`,
    fecha_nacimiento: '1990-01-01',
    correo: `registro-${numeroDocumento}@correounivalle.edu.co`,
    vinculo: 'estudiante',
    contrasena: 'ClavePrueba9',
  };
}

function crearDbConBarreraExistencia(db) {
  let consultas = 0;
  let liberar;
  const ambasConsultas = new Promise((resolve) => {
    liberar = resolve;
  });

  return {
    connect: () => db.connect(),
    async query(sql, valores) {
      const resultado = await db.query(sql, valores);
      if (sql.includes('SELECT') && sql.includes('AS existe') && consultas < 2) {
        consultas += 1;
        if (consultas === 2) liberar();
        await ambasConsultas;
      }
      return resultado;
    },
  };
}

describeConBase('POST /api/auth/registro', () => {
  let pool;
  const documentos = [];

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

  test('crea un paciente y responde solo con el mensaje definido', async () => {
    const { app, logger } = crearApp(pool);
    const datos = {
      ...crearDatosRegistro(documentos),
      rol: 'administrador',
      telefono: '3001234567',
    };
    const respuesta = await request(app).post('/api/auth/registro').send(datos);

    expect(respuesta.status).toBe(201);
    expect(respuesta.body).toEqual({
      mensaje: 'Cuenta creada. Ahora puedes iniciar sesión.',
    });
    expect(Object.keys(respuesta.body)).toEqual(['mensaje']);
    expect(respuesta.headers.location).toBeUndefined();
    expect(respuesta.headers['set-cookie']).toBeUndefined();
    expect(respuesta.text).not.toContain(datos.numero_documento);
    expect(respuesta.text).not.toContain(datos.correo);
    expect(respuesta.text).not.toContain(datos.contrasena);
    expect(respuesta.text).not.toContain('administrador');

    const { rows } = await pool.query(
      `SELECT rol, activo, debe_cambiar_contrasena, contrasena_hash
       FROM usuarios WHERE tipo_documento = $1 AND numero_documento = $2`,
      [datos.tipo_documento, datos.numero_documento]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      rol: 'paciente',
      activo: true,
      debe_cambiar_contrasena: false,
    });
    expect(rows[0].contrasena_hash).not.toBe(datos.contrasena);
    expect(respuesta.text).not.toContain(rows[0].contrasena_hash);

    const registros = JSON.stringify([...logger.info.mock.calls, ...logger.error.mock.calls]);
    expect(registros).not.toContain(datos.numero_documento);
    expect(registros).not.toContain(datos.correo);
    expect(registros).not.toContain(datos.contrasena);
  });

  test('responde 400 con una indicación clara para corregir datos inválidos', async () => {
    const { app } = crearApp(pool);
    const respuesta = await request(app)
      .post('/api/auth/registro')
      .send({ ...crearDatosRegistro(documentos), correo: 'usuario@example.com' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.codigo).toBe('DATOS_INVALIDOS');
    expect(respuesta.body.error.detalles).toContainEqual(
      expect.objectContaining({
        campo: 'correo',
        mensaje: 'Usa un correo que termine en @correounivalle.edu.co.',
      })
    );
  });

  test('usa el mismo 409 para documento repetido y correo repetido con otra capitalización', async () => {
    const { app } = crearApp(pool);
    const original = crearDatosRegistro(documentos);
    const creado = await request(app).post('/api/auth/registro').send(original);
    expect(creado.status).toBe(201);

    const duplicadoDocumento = await request(app)
      .post('/api/auth/registro')
      .send({
        ...crearDatosRegistro(documentos),
        tipo_documento: original.tipo_documento,
        numero_documento: original.numero_documento,
      });
    const duplicadoCorreo = await request(app)
      .post('/api/auth/registro')
      .send({
        ...crearDatosRegistro(documentos),
        correo: original.correo.toUpperCase(),
      });

    expect(duplicadoDocumento.status).toBe(409);
    expect(duplicadoCorreo.status).toBe(409);
    expect(duplicadoDocumento.body).toEqual(duplicadoCorreo.body);
    expect(duplicadoDocumento.body).toEqual({
      error: {
        codigo: 'CUENTA_EXISTENTE',
        mensaje:
          'Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión.',
      },
    });
  });

  test('traduce a 409 una colisión 23505 entre dos registros simultáneos', async () => {
    const datos = crearDatosRegistro(documentos);
    const dbConBarrera = crearDbConBarreraExistencia(pool);
    const { app } = crearApp(dbConBarrera);
    const [primera, segunda] = await Promise.all([
      request(app).post('/api/auth/registro').send(datos),
      request(app).post('/api/auth/registro').send(datos),
    ]);

    expect([primera.status, segunda.status].sort()).toEqual([201, 409]);
    const conflicto = primera.status === 409 ? primera : segunda;
    expect(conflicto.body).toEqual({
      error: {
        codigo: 'CUENTA_EXISTENTE',
        mensaje:
          'Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión.',
      },
    });
  });

  test('responde 429 después de diez intentos fallidos de registro en quince minutos por IP', async () => {
    const { app } = crearApp({ query: jest.fn() });
    const respuestas = [];
    for (let intento = 0; intento < 11; intento += 1) {
      respuestas.push(await request(app).post('/api/auth/registro').send({}));
    }

    expect(respuestas.slice(0, 10).every((respuesta) => respuesta.status === 400)).toBe(true);
    expect(respuestas[10].status).toBe(429);
    expect(respuestas[10].headers['retry-after']).toMatch(/^\d+$/);
    expect(Number(respuestas[10].headers['retry-after'])).toBeGreaterThan(0);
    expect(respuestas[10].body).toEqual({
      error: {
        codigo: 'LIMITE_DE_REGISTROS',
        mensaje: 'Has alcanzado el límite de intentos de registro. Intenta de nuevo más tarde.',
      },
    });
  });
});
