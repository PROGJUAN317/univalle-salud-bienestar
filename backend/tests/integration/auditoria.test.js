/* Bitácora y métricas contra PostgreSQL. La tabla auditoria no admite borrar, así que estas
   pruebas solo corren en la base temporal univalle_test: sus registros quedan allí. */
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');
const auditoriaRepo = require('../../src/repositories/auditoria');
const { ejecutarEnTransaccion } = require('../../src/repositories/transacciones');
const { crearPrimerAdmin } = require('../../src/services/auth');
const { crearServicioProfesionales } = require('../../src/services/profesionales');
const { crearServicioUsuarios } = require('../../src/services/usuarios');

const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-ficticio-para-auditoria' };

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
  throw new Error('Las pruebas de auditoría en CI requieren la base local temporal univalle_test.');
}
const describeConBase = usaBaseTemporal() ? describe : describe.skip;

jest.setTimeout(30000);

describeConBase('bitácora y métricas con PostgreSQL temporal', () => {
  let pool;
  let app;
  let admin;
  const creados = [];

  async function crearUsuario(rol, { activo = true, vinculo = 'trabajador' } = {}) {
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo, activo
       ) VALUES ('CC', $1, $2, '1990-01-01', $3, 'hash-de-prueba', $4, $5, $6)
       RETURNING id`,
      [crypto.randomBytes(8).toString('hex'), `Persona ${rol}`, `${crypto.randomUUID()}@example.test`, rol, vinculo, activo]
    );
    creados.push(rows[0].id);
    return rows[0].id;
  }

  const datosPersona = () => ({
    tipo_documento: 'CC',
    numero_documento: crypto.randomBytes(8).toString('hex'),
    nombre_completo: 'Persona Nueva',
    fecha_nacimiento: '1990-01-01',
    correo: `bitacora-${crypto.randomBytes(8).toString('hex')}@correounivalle.edu.co`,
  });

  const pedir = (actorId, metodo, ruta, cuerpo) =>
    request(app)[metodo](`/api${ruta}`)
      .set('Authorization', `Bearer ${jwt.sign({ sub: String(actorId) }, config.jwtSecret)}`)
      .send(cuerpo);

  const registrosDe = async (titularId) =>
    (await pool.query(
      'SELECT actor_id, titular_id, accion, entidad, entidad_id, origen FROM auditoria WHERE titular_id = $1 ORDER BY id',
      [titularId]
    )).rows;

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl, max: 4 });
    app = createApp({ db: pool, config, logger: { info: jest.fn(), error: jest.fn() } });
    admin = await crearUsuario('administrador');
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query('DELETE FROM profesionales WHERE usuario_id = ANY($1::bigint[])', [creados]);
    await pool.query('DELETE FROM usuarios WHERE id = ANY($1::bigint[])', [creados]);
    await pool.end();
  });

  describe('tabla', () => {
    const evento = () => ({
      actor_id: admin, titular_id: admin, accion: 'usuario.crear', entidad_id: admin, origen: 'autogestion',
    });

    test('registrar se deshace con la transacción de la operación', async () => {
      const titular = await crearUsuario('paciente');
      await expect(ejecutarEnTransaccion(pool, async (cliente) => {
        await auditoriaRepo.registrar(cliente, { ...evento(), titular_id: titular });
        throw new Error('la operación falló');
      })).rejects.toThrow('la operación falló');
      expect(await registrosDe(titular)).toEqual([]);
    });

    test.each([
      ['UPDATE', "UPDATE auditoria SET accion = 'usuario.otro'"],
      ['DELETE', 'DELETE FROM auditoria'],
      ['TRUNCATE', 'TRUNCATE auditoria'],
    ])('la base rechaza %s', async (_nombre, sql) => {
      await auditoriaRepo.registrar(pool, evento());
      await expect(pool.query(sql)).rejects.toThrow('La bitácora solo admite inserciones.');
    });

    test.each([
      ['origen desconocido', { origen: 'otro' }],
      ['actor vacío', { actor_id: null }],
      ['entidad vacía', { entidad_id: null }],
    ])('la base rechaza %s', async (_caso, cambio) => {
      await expect(auditoriaRepo.registrar(pool, { ...evento(), ...cambio })).rejects.toThrow();
    });
  });

  describe('operaciones registradas', () => {
    test('el registro público queda como autogestión de la propia persona', async () => {
      const datos = datosPersona();
      const respuesta = await request(app).post('/api/auth/registro')
        .send({ ...datos, vinculo: 'estudiante', contrasena: 'ClavePrueba9' });
      expect(respuesta.status).toBe(201);
      const { rows } = await pool.query('SELECT id FROM usuarios WHERE numero_documento = $1', [datos.numero_documento]);
      const { id } = rows[0];
      creados.push(id);
      expect(await registrosDe(id)).toEqual([{
        actor_id: id, titular_id: id, accion: 'usuario.crear', entidad: 'usuario', entidad_id: id, origen: 'autogestion',
      }]);
    });

    test('crear un profesional guarda quién lo creó', async () => {
      const respuesta = await pedir(admin, 'post', '/profesionales', { ...datosPersona(), especialidad: 'psicologia' });
      expect(respuesta.status).toBe(201);
      const { id, usuario_id: usuarioId } = respuesta.body.profesional;
      creados.push(usuarioId);
      expect(await registrosDe(usuarioId)).toEqual([{
        actor_id: admin, titular_id: usuarioId, accion: 'profesional.crear', entidad: 'profesional', entidad_id: id,
        origen: 'administrativa',
      }]);
    });

    test('cambiar rol y estado se registra; repetir el mismo valor no', async () => {
      const persona = await crearUsuario('paciente');
      for (const [ruta, cuerpo] of [
        ['rol', { rol: 'administrador' }], ['rol', { rol: 'administrador' }],
        ['estado', { activo: false }], ['estado', { activo: false }],
      ]) {
        expect((await pedir(admin, 'patch', `/usuarios/${persona}/${ruta}`, cuerpo)).status).toBe(200);
      }
      const comun = { actor_id: admin, titular_id: persona, entidad: 'usuario', entidad_id: persona, origen: 'administrativa' };
      expect(await registrosDe(persona)).toEqual([
        { ...comun, accion: 'usuario.cambiar_rol' },
        { ...comun, accion: 'usuario.cambiar_estado' },
      ]);
    });

    test('el primer administrador se registra con su propia cuenta como actor', async () => {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        await cliente.query("UPDATE usuarios SET rol = 'paciente' WHERE rol = 'administrador'");
        const datos = datosPersona();
        await crearPrimerAdmin(cliente, { ...datos, contrasena: 'ClavePrueba9' });
        const { rows } = await cliente.query(
          `SELECT a.accion, a.origen, a.actor_id = u.id AS es_propia
           FROM auditoria a JOIN usuarios u ON u.id = a.titular_id WHERE u.numero_documento = $1`,
          [datos.numero_documento]
        );
        expect(rows).toEqual([{ accion: 'usuario.crear', origen: 'administrativa', es_propia: true }]);
      } finally {
        await cliente.query('ROLLBACK');
        cliente.release();
      }
    });

    test('si la bitácora falla, la operación tampoco se guarda', async () => {
      const auditoria = { registrar: jest.fn().mockRejectedValue(new Error('bitácora caída')) };
      const persona = await crearUsuario('paciente');
      await expect(crearServicioUsuarios({ db: pool, auditoria }).cambiarEstado(persona, false, admin))
        .rejects.toThrow('bitácora caída');
      expect((await pool.query('SELECT activo FROM usuarios WHERE id = $1', [persona])).rows[0].activo).toBe(true);

      const datos = { ...datosPersona(), especialidad: 'psicologia' };
      await expect(crearServicioProfesionales({ db: pool, auditoria }).crearProfesional(datos, admin))
        .rejects.toThrow('bitácora caída');
      expect((await pool.query('SELECT 1 FROM usuarios WHERE numero_documento = $1', [datos.numero_documento])).rows)
        .toEqual([]);
    });
  });

  describe('GET /api/auditoria', () => {
    test('pagina del más reciente al más antiguo, con nombres y sin otros datos personales', async () => {
      const persona = await crearUsuario('paciente');
      await pedir(admin, 'patch', `/usuarios/${persona}/rol`, { rol: 'administrador' });
      await pedir(admin, 'patch', `/usuarios/${persona}/estado`, { activo: false });

      const primera = await pedir(admin, 'get', '/auditoria?limite=1');
      const segunda = await pedir(admin, 'get', '/auditoria?limite=1&pagina=2');
      expect(primera.status).toBe(200);
      expect(primera.body).toEqual({
        registros: [{
          id: expect.any(String), ocurrido_en: expect.any(String), accion: 'usuario.cambiar_estado',
          entidad: 'usuario', entidad_id: persona, origen: 'administrativa',
          actor_id: admin, actor_nombre: 'Persona administrador',
          titular_id: persona, titular_nombre: 'Persona paciente',
        }],
        pagina: 1, limite: 1, total: expect.any(Number),
      });
      expect(segunda.body.registros[0].accion).toBe('usuario.cambiar_rol');
      expect(segunda.body.total).toBe(primera.body.total);

      const filtrada = await pedir(admin, 'get', '/auditoria?accion=usuario.cambiar_rol');
      expect(new Set(filtrada.body.registros.map(({ accion }) => accion))).toEqual(new Set(['usuario.cambiar_rol']));
    });

    test('las fechas son días completos de Bogotá', async () => {
      const titular = await crearUsuario('paciente');
      // Primer y último instante del 10 de marzo de 2020 en Bogotá, y sus vecinos fuera del día.
      for (const instante of [
        '2020-03-10T04:59:59Z', '2020-03-10T05:00:00Z', '2020-03-11T04:59:59Z', '2020-03-11T05:00:00Z',
      ]) {
        await pool.query(
          `INSERT INTO auditoria (ocurrido_en, actor_id, titular_id, accion, entidad, entidad_id, origen)
           VALUES ($1, $2, $3, 'usuario.crear', 'usuario', $3, 'administrativa')`,
          [instante, admin, titular]
        );
      }
      const { body } = await pedir(admin, 'get', '/auditoria?desde=2020-03-10&hasta=2020-03-10');
      const propios = body.registros.filter((registro) => registro.titular_id === titular);
      expect(propios.map(({ ocurrido_en: instante }) => instante))
        .toEqual(['2020-03-11T04:59:59.000Z', '2020-03-10T05:00:00.000Z']);
    });
  });

  test('GET /api/metricas cuenta solo lo vigente', async () => {
    const leer = async () => (await pedir(admin, 'get', '/metricas')).body.metricas;
    const antes = await leer();

    const paciente = await crearUsuario('paciente', { vinculo: 'estudiante' });
    await crearUsuario('paciente', { activo: false });
    const usuarioProfesional = await crearUsuario('profesional');
    const { rows: [profesional] } = await pool.query(
      "INSERT INTO profesionales (usuario_id, especialidad) VALUES ($1, 'odontologia') RETURNING id", [usuarioProfesional]
    );
    const eventos = [];
    try {
      const cita = (inicio, estado) => pool.query(
        `INSERT INTO citas (paciente_id, profesional_id, inicio, fin, estado, origen, creada_por_id,
                            cancelada_por_id, cancelada_en, motivo_cancelacion)
         VALUES ($1, $2, $3::timestamptz, $3::timestamptz + interval '1 hour', $4, 'autogestion', $1,
                 CASE WHEN $4 = 'cancelada' THEN $1::bigint END, CASE WHEN $4 = 'cancelada' THEN now() END,
                 CASE WHEN $4 = 'cancelada' THEN 'prueba' END)`,
        [paciente, profesional.id, inicio, estado]
      );
      await cita('2099-01-05T15:00:00Z', 'activa');
      await cita('2020-01-06T15:00:00Z', 'activa');
      await cita('2099-01-05T16:00:00Z', 'cancelada');

      for (const [fecha, estado] of [
        ['2099-01-05T15:00:00Z', 'activo'], ['2020-01-05T15:00:00Z', 'activo'], ['2099-01-05T15:00:00Z', 'cancelado'],
      ]) {
        const { rows } = await pool.query(
          'INSERT INTO eventos (nombre, fecha_hora, cupos, estado, creado_por_id) VALUES ($1, $2, 10, $3, $4) RETURNING id',
          ['Evento de prueba', fecha, estado, admin]
        );
        eventos.push(rows[0].id);
        await pool.query(
          "INSERT INTO inscripciones (evento_id, usuario_id, origen, inscrita_por_id) VALUES ($1, $2, 'autogestion', $2)",
          [rows[0].id, paciente]
        );
      }

      const despues = await leer();
      const diferencia = (a, b) => Object.fromEntries(Object.entries(b).map(([clave, valor]) =>
        [clave, typeof valor === 'object' ? diferencia(a[clave], valor) : valor - a[clave]]));
      expect(diferencia(antes, despues)).toEqual({
        usuarios: {
          activos: 2, inactivos: 1,
          por_rol: { paciente: 1, profesional: 1, administrador: 0 },
          por_vinculo: { estudiante: 1, trabajador: 1 },
        },
        citas: {
          por_estado: { activa: 2, cancelada: 1 },
          proximas: 1,
          proximas_por_especialidad: { psicologia: 0, odontologia: 1 },
        },
        eventos: { proximos: 1, cupos: 10, cupos_ocupados: 1 },
      });
    } finally {
      await pool.query('DELETE FROM inscripciones WHERE evento_id = ANY($1::bigint[])', [eventos]);
      await pool.query('DELETE FROM eventos WHERE id = ANY($1::bigint[])', [eventos]);
      await pool.query('DELETE FROM citas WHERE profesional_id = $1', [profesional.id]);
    }
  });
});
