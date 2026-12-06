const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const { ZodError } = require('zod');
const { env } = require('../../src/config/env');
const { exigirContrasenaActualizada } = require('../../src/middlewares/protegida');
const { crearRepositorioUsuarios } = require('../../src/repositories/usuarios');
const { crearPrimerAdmin, crearServicioAuth } = require('../../src/services/auth');

const hostsLocales = ['localhost', '127.0.0.1', '::1'];
const CONTRASENA_MINIMA = 'Clave123';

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
    'La prueba de primer administrador en CI requiere la base local temporal univalle_test.'
  );
}
const describeConBaseTemporal = ejecutarConBaseTemporal ? describe : describe.skip;

function datosPrimerAdmin(overrides = {}) {
  const identificador = crypto.randomBytes(8).toString('hex');
  return {
    tipo_documento: 'CC',
    numero_documento: identificador,
    nombre_completo: 'Administradora de Prueba',
    correo: `admin-${identificador}@correounivalle.edu.co`,
    fecha_nacimiento: '1990-01-01',
    contrasena: CONTRASENA_MINIMA,
    ...overrides,
  };
}

async function insertarUsuario(client, datos, rol, activo = true) {
  const { rows } = await client.query(
    `INSERT INTO usuarios (
       tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
       correo, contrasena_hash, rol, vinculo, activo, debe_cambiar_contrasena
     ) VALUES ($1, $2, $3, $4, $5, 'hash-de-prueba', $6, $7, $8, TRUE)
     RETURNING id, rol`,
    [
      datos.tipo_documento,
      datos.numero_documento,
      datos.nombre_completo,
      datos.fecha_nacimiento,
      datos.correo,
      rol,
      rol === 'paciente' ? 'estudiante' : 'trabajador',
      activo,
    ]
  );
  return rows[0];
}

async function enTransaccion(fn) {
  const client = await pool.connect();
  let transaccionIniciada = false;
  try {
    await client.query('BEGIN');
    transaccionIniciada = true;
    return await fn(client);
  } finally {
    try {
      if (transaccionIniciada) await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
}

function evaluarMiddleware(debeCambiarContrasena) {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
  const next = jest.fn();
  exigirContrasenaActualizada(
    { usuario: { debe_cambiar_contrasena: debeCambiarContrasena } },
    res,
    next
  );
  return { res, next };
}

let pool;

describeConBaseTemporal('crear primer administrador', () => {
  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  });

  afterAll(async () => {
    await pool.end();
  });

  test('crea un administrador trabajador y activo con contraseña temporal de 8 caracteres', async () =>
    enTransaccion(async (client) => {
      const datos = datosPrimerAdmin();
      const resultado = await crearPrimerAdmin(client, datos);
      const { rows } = await client.query(
        `SELECT tipo_documento, numero_documento, nombre_completo, correo,
                rol, vinculo, activo, debe_cambiar_contrasena, contrasena_hash
         FROM usuarios
         WHERE tipo_documento = $1 AND numero_documento = $2`,
        [datos.tipo_documento, datos.numero_documento]
      );

      expect(resultado).toBeUndefined();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        tipo_documento: datos.tipo_documento,
        numero_documento: datos.numero_documento,
        nombre_completo: datos.nombre_completo,
        correo: datos.correo,
        rol: 'administrador',
        vinculo: 'trabajador',
        activo: true,
        debe_cambiar_contrasena: true,
      });
      expect(rows[0].contrasena_hash).not.toBe(datos.contrasena);
      expect(await bcrypt.compare(datos.contrasena, rows[0].contrasena_hash)).toBe(true);
    }));

  test('rechaza datos faltantes e inválidos', async () =>
    enTransaccion(async (client) => {
      const faltantes = datosPrimerAdmin();
      delete faltantes.correo;
      await expect(crearPrimerAdmin(client, faltantes)).rejects.toBeInstanceOf(ZodError);

      const correoInvalido = datosPrimerAdmin({ correo: 'admin@example.com' });
      await expect(crearPrimerAdmin(client, correoInvalido)).rejects.toMatchObject({
        name: 'ZodError',
      });
    }));

  test('rechaza una contraseña inicial de 7 caracteres', async () =>
    enTransaccion(async (client) => {
      const datos = datosPrimerAdmin({ contrasena: 'Clave12' });
      await expect(crearPrimerAdmin(client, datos)).rejects.toMatchObject({
        name: 'ZodError',
      });
    }));

  test.each([true, false])(
    'rechaza crear otro administrador aunque el existente tenga activo=%s',
    async (activo) =>
      enTransaccion(async (client) => {
        await insertarUsuario(client, datosPrimerAdmin(), 'administrador', activo);
        await expect(crearPrimerAdmin(client, datosPrimerAdmin())).rejects.toMatchObject({
          codigo: 'PRIMER_ADMIN_YA_EXISTE',
          message: 'Ya existe una cuenta con rol administrador; no se creó otra.',
        });
      })
  );

  test.each(['numero_documento', 'correo'])(
    'rechaza un %s que ya pertenece a un paciente sin cambiar su rol',
    async (campo) =>
      enTransaccion(async (client) => {
        const datosAdmin = datosPrimerAdmin();
        const datosPaciente = datosPrimerAdmin({
          [campo]: datosAdmin[campo],
        });
        const paciente = await insertarUsuario(client, datosPaciente, 'paciente');

        await expect(crearPrimerAdmin(client, datosAdmin)).rejects.toMatchObject({
          codigo: 'CUENTA_EXISTENTE',
          message:
            'El documento o el correo ya pertenece a una cuenta. No se promovió a administrador.',
        });

        const { rows } = await client.query('SELECT rol FROM usuarios WHERE id = $1', [
          paciente.id,
        ]);
        expect(rows[0].rol).toBe('paciente');
      })
  );

  test('bloquea el acceso hasta que se cambia la contraseña', async () =>
    enTransaccion(async (client) => {
      const datos = datosPrimerAdmin();
      await crearPrimerAdmin(client, datos);
      const { rows } = await client.query(
        `SELECT id, contrasena_hash, debe_cambiar_contrasena
         FROM usuarios
         WHERE tipo_documento = $1 AND numero_documento = $2`,
        [datos.tipo_documento, datos.numero_documento]
      );
      const admin = rows[0];

      const bloqueado = evaluarMiddleware(admin.debe_cambiar_contrasena);
      expect(bloqueado.res.status).toHaveBeenCalledWith(403);
      expect(bloqueado.res.json).toHaveBeenCalledWith({
        error: {
          codigo: 'CAMBIO_CONTRASENA_REQUERIDO',
          mensaje: 'Debes cambiar tu contraseña antes de continuar.',
        },
      });
      expect(bloqueado.next).not.toHaveBeenCalled();

      const auth = crearServicioAuth({ usuarios: crearRepositorioUsuarios(client) });
      await auth.cambiarContrasena({
        id: admin.id,
        contrasena_actual: datos.contrasena,
        contrasena_nueva: 'ClaveNueva24',
      });

      const actualizada = await client.query(
        'SELECT debe_cambiar_contrasena FROM usuarios WHERE id = $1',
        [admin.id]
      );
      const desbloqueado = evaluarMiddleware(actualizada.rows[0].debe_cambiar_contrasena);
      expect(desbloqueado.next).toHaveBeenCalledTimes(1);
      expect(desbloqueado.res.status).not.toHaveBeenCalled();
    }));
});
