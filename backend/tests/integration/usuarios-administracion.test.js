/* Administración de usuarios contra PostgreSQL. La regla del último administrador depende de
   cuántos hay en toda la base, así que solo corre en la base temporal univalle_test. Los
   administradores que ya existan se desactivan durante la suite y se restauran al final. */
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');
const profesionalesRepo = require('../../src/repositories/profesionales');
const { crearRepositorioUsuarios } = require('../../src/repositories/usuarios');
const { crearServicioUsuarios } = require('../../src/services/usuarios');

const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-ficticio-para-usuarios' };

function usaBaseTemporal() {
  if (process.env.CI !== 'true' || !env.databaseUrl) return false;
  try {
    const url = new URL(env.databaseUrl);
    return ['localhost', '127.0.0.1', '::1'].includes(url.hostname) && url.pathname === '/univalle_test';
  } catch {
    return false;
  }
}

if (process.env.CI === 'true' && !usaBaseTemporal()) {
  throw new Error('Las pruebas de usuarios en CI requieren la base local temporal univalle_test.');
}
const describeConBase = usaBaseTemporal() ? describe : describe.skip;

jest.setTimeout(30000);

// Tiempo que cada cambio espera entre leer y escribir, para que dos simultáneos se crucen siempre.
const ESPERA_MS = 200;
const esperar = () => new Promise((resolve) => setTimeout(resolve, ESPERA_MS));

describeConBase('administración de usuarios con PostgreSQL temporal', () => {
  let pool;
  let app;
  let adminsPrevios = [];
  let creados = [];

  async function crearUsuario(rol, { activo = true, documento, tipo = 'CC' } = {}) {
    const numero = documento || crypto.randomBytes(8).toString('hex');
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo, activo
       ) VALUES ($1, $2, 'Persona Prueba', '1990-01-01', $3, 'hash-de-prueba', $4, 'trabajador', $5)
       RETURNING id, numero_documento`,
      [tipo, numero, `${crypto.randomUUID()}@example.test`, rol, activo]
    );
    creados.push(rows[0].id);
    if (rol === 'profesional') {
      await profesionalesRepo.crear(pool, { usuario_id: rows[0].id, especialidad: 'psicologia' });
    }
    return rows[0];
  }

  const pedir = (actor, metodo, ruta, cuerpo) =>
    request(app)[metodo](`/api/usuarios${ruta}`)
      .set('Authorization', `Bearer ${jwt.sign({ sub: String(actor.id) }, config.jwtSecret)}`)
      .send(cuerpo);

  const leer = async (id) =>
    (await pool.query('SELECT rol, activo FROM usuarios WHERE id = $1', [id])).rows[0];

  const administradoresActivos = async () =>
    (await pool.query(
      "SELECT COUNT(*)::int AS total FROM usuarios WHERE rol = 'administrador' AND activo"
    )).rows[0].total;

  const estaDisponible = async (usuarioId) =>
    (await pool.query('SELECT activo FROM profesionales WHERE usuario_id = $1', [usuarioId])).rows[0].activo;

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl, max: 4 });
    const { rows } = await pool.query(
      "UPDATE usuarios SET activo = FALSE WHERE rol = 'administrador' AND activo RETURNING id"
    );
    adminsPrevios = rows.map(({ id }) => id);
    app = createApp({ db: pool, config, logger: { info: jest.fn(), error: jest.fn() } });
  });

  afterEach(async () => {
    await pool.query('DELETE FROM profesionales WHERE usuario_id = ANY($1::bigint[])', [creados]);
    await pool.query('DELETE FROM usuarios WHERE id = ANY($1::bigint[])', [creados]);
    creados = [];
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query('UPDATE usuarios SET activo = TRUE WHERE id = ANY($1::bigint[])', [adminsPrevios]);
    await pool.end();
  });

  test('busca por documento exacto y devuelve solo id, nombre y documento', async () => {
    const admin = await crearUsuario('administrador');
    const documento = crypto.randomBytes(8).toString('hex');
    const cedula = await crearUsuario('paciente', { documento });
    const pasaporte = await crearUsuario('paciente', { documento, tipo: 'PA' });

    const respuesta = await pedir(admin, 'get', `?documento=${documento}`);
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.usuarios).toEqual([
      { id: cedula.id, nombre_completo: 'Persona Prueba', tipo_documento: 'CC', numero_documento: documento },
      { id: pasaporte.id, nombre_completo: 'Persona Prueba', tipo_documento: 'PA', numero_documento: documento },
    ]);

    const parcial = await pedir(admin, 'get', `?documento=${documento.slice(0, 8)}`);
    expect(parcial.body).toEqual({ usuarios: [] });
  });

  test.each(['paciente', 'profesional'])('%s recibe 403 y no cambia nada', async (rol) => {
    const actor = await crearUsuario(rol);
    const admin = await crearUsuario('administrador');

    const respuestas = [
      await pedir(actor, 'get', `?documento=${admin.numero_documento}`),
      await pedir(actor, 'patch', `/${actor.id}/rol`, { rol: 'administrador' }),
      await pedir(actor, 'patch', `/${admin.id}/estado`, { activo: false }),
    ];
    expect(respuestas.map(({ status }) => status)).toEqual([403, 403, 403]);
    expect(await leer(actor.id)).toEqual({ rol, activo: true });
    expect(await leer(admin.id)).toEqual({ rol: 'administrador', activo: true });
  });

  test('asciende, desactiva y reactiva a una persona', async () => {
    const admin = await crearUsuario('administrador');
    const persona = await crearUsuario('paciente');

    const ascenso = await pedir(admin, 'patch', `/${persona.id}/rol`, { rol: 'administrador' });
    expect(ascenso.status).toBe(200);
    expect(ascenso.body).toEqual({
      usuario: { id: persona.id, nombre_completo: 'Persona Prueba', rol: 'administrador', activo: true },
    });

    expect((await pedir(admin, 'patch', `/${persona.id}/estado`, { activo: false })).status).toBe(200);
    // El rol y el estado se leen en cada petición: el token que ya tenía deja de servir.
    expect((await pedir(persona, 'get', '?documento=1234')).status).toBe(401);
    const reactivacion = await pedir(admin, 'patch', `/${persona.id}/estado`, { activo: true });
    expect(reactivacion.body.usuario.activo).toBe(true);
  });

  test('responde 404 si la persona no existe', async () => {
    const admin = await crearUsuario('administrador');
    const respuesta = await pedir(admin, 'patch', `/${'9'.repeat(18)}/estado`, { activo: false });
    expect(respuesta.status).toBe(404);
    expect(respuesta.body.error.codigo).toBe('USUARIO_NO_ENCONTRADO');
  });

  test.each([
    ['degradarse', 'rol', { rol: 'paciente' }],
    ['desactivarse', 'estado', { activo: false }],
  ])('el último administrador activo no puede %s; con otro activo sí', async (_caso, ruta, cuerpo) => {
    const admin = await crearUsuario('administrador');
    const otro = await crearUsuario('administrador', { activo: false });

    const rechazo = await pedir(admin, 'patch', `/${admin.id}/${ruta}`, cuerpo);
    expect(rechazo.status).toBe(409);
    expect(rechazo.body.error.codigo).toBe('ULTIMO_ADMINISTRADOR');
    expect(await leer(admin.id)).toEqual({ rol: 'administrador', activo: true });

    await pedir(admin, 'patch', `/${otro.id}/estado`, { activo: true });
    expect((await pedir(admin, 'patch', `/${admin.id}/${ruta}`, cuerpo)).status).toBe(200);
    expect(await administradoresActivos()).toBe(1);
  });

  test('el perfil profesional sigue al rol y al estado de la cuenta', async () => {
    const admin = await crearUsuario('administrador');
    const profesional = await crearUsuario('profesional');
    const cambiar = (ruta, cuerpo) => pedir(admin, 'patch', `/${profesional.id}/${ruta}`, cuerpo);

    await cambiar('rol', { rol: 'paciente' });
    expect(await estaDisponible(profesional.id)).toBe(false);
    await cambiar('rol', { rol: 'profesional' });
    expect(await estaDisponible(profesional.id)).toBe(true);
    await cambiar('estado', { activo: false });
    expect(await estaDisponible(profesional.id)).toBe(false);
    await cambiar('estado', { activo: true });
    expect(await estaDisponible(profesional.id)).toBe(true);
  });

  test('no convierte en profesional a quien no tiene especialidad', async () => {
    const admin = await crearUsuario('administrador');
    const persona = await crearUsuario('paciente');
    const respuesta = await pedir(admin, 'patch', `/${persona.id}/rol`, { rol: 'profesional' });
    expect(respuesta.status).toBe(409);
    expect(respuesta.body.error.codigo).toBe('PROFESIONAL_SIN_ESPECIALIDAD');
    expect(await leer(persona.id)).toEqual({ rol: 'paciente', activo: true });
  });

  describe('dos administradores pierden el acceso a la vez', () => {
    // Igual al repositorio real, pero espera después de leer para forzar el cruce.
    function servicioLento({ conBloqueo }) {
      return crearServicioUsuarios({
        db: pool,
        usuariosDe: (cliente) => ({
          ...crearRepositorioUsuarios(cliente),
          async bloquearConAdministradoresActivos(id) {
            const filas = conBloqueo
              ? await crearRepositorioUsuarios(cliente).bloquearConAdministradoresActivos(id)
              : (await cliente.query(
                "SELECT id, rol, activo FROM usuarios WHERE id = $1 OR (rol = 'administrador' AND activo)",
                [id]
              )).rows;
            await esperar();
            return filas;
          },
        }),
      });
    }

    async function cruzar(servicio) {
      const a = await crearUsuario('administrador');
      const b = await crearUsuario('administrador');
      return Promise.allSettled([
        servicio.cambiarRol(b.id, 'paciente', a.id),
        servicio.cambiarEstado(a.id, false, b.id),
      ]);
    }

    test('con el bloqueo, uno pasa, el otro se rechaza y queda un administrador', async () => {
      const resultados = await cruzar(servicioLento({ conBloqueo: true }));
      expect(resultados.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(resultados.find(({ status }) => status === 'rejected').reason.codigo).toBe('ULTIMO_ADMINISTRADOR');
      expect(await administradoresActivos()).toBe(1);
    });

    test('sin el bloqueo el sistema sí queda sin administradores (demuestra el riesgo)', async () => {
      const resultados = await cruzar(servicioLento({ conBloqueo: false }));
      expect(resultados.map(({ status }) => status)).toEqual(['fulfilled', 'fulfilled']);
      expect(await administradoresActivos()).toBe(0);
    });
  });
});
