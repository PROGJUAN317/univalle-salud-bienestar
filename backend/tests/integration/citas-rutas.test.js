const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');
const citasRepository = require('../../src/repositories/citas');
const profesionalesRepository = require('../../src/repositories/profesionales');
const { crearServicioCitas } = require('../../src/services/citas');

const config = {
  nodeEnv: 'test',
  trustProxyHops: 0,
  jwtSecret: 'secreto-ficticio-para-rutas-de-citas',
};
const hayBase = Boolean(env.databaseUrl);
const AHORA = new Date('2026-12-01T10:00:00-05:00');
if (process.env.CI && !hayBase) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas de rutas de citas.');
}
const describeConBase = hayBase ? describe : describe.skip;

describeConBase('rutas de citas con PostgreSQL', () => {
  let pool;
  let siguienteUsuario = 0;
  const prefijo = crypto.randomInt(100000000, 999999999).toString();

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

  async function crearUsuario(cliente, rol, nombre = 'Persona de prueba') {
    const numero = `${prefijo}${String(siguienteUsuario++).padStart(3, '0')}`;
    const { rows } = await cliente.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', $1, $2, '1990-01-01', $3, 'hash-de-prueba', $4, $5)
       RETURNING id`,
      [
        numero,
        nombre,
        `citas-rutas-${numero}@example.test`,
        rol,
        rol === 'paciente' ? 'estudiante' : 'trabajador',
      ]
    );
    return rows[0].id;
  }

  async function crearProfesional(cliente, usuarioId) {
    return profesionalesRepository.crear(cliente, {
      usuario_id: usuarioId,
      especialidad: 'psicologia',
    });
  }

  function crearAplicacion(cliente) {
    return createApp({
      db: cliente,
      config,
      logger: { info: jest.fn(), error: jest.fn() },
      servicioCitas: crearServicioCitas({
        db: cliente,
        ahora: () => AHORA,
        // Cada prueba ya corre dentro de una transacción que se revierte al final.
        enTransaccion: (db, operacion) => operacion(db),
      }),
    });
  }

  function tokenPara(usuarioId) {
    return jwt.sign({ sub: String(usuarioId) }, config.jwtSecret, { algorithm: 'HS256' });
  }

  function agendar(app, token, body) {
    return request(app)
      .post('/api/citas')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  function reprogramar(app, token, id, body) {
    return request(app)
      .patch(`/api/citas/${id}/reprogramar`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  function cancelar(app, token, id, body) {
    return request(app)
      .post(`/api/citas/${id}/cancelacion`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  function consultar(app, token, ruta = '/api/citas') {
    return request(app)
      .get(ruta)
      .set('Authorization', `Bearer ${token}`);
  }

  async function crearCita(cliente, pacienteId, profesionalId, inicio) {
    const inicioUtc = new Date(inicio);
    return citasRepository.crear(cliente, {
      paciente_id: pacienteId,
      profesional_id: profesionalId,
      inicio,
      fin: new Date(inicioUtc.getTime() + 60 * 60 * 1000),
      origen: 'autogestion',
      creada_por_id: pacienteId,
    });
  }

  function sumarFecha(fecha, dias) {
    const resultado = new Date(`${fecha}T00:00:00Z`);
    resultado.setUTCDate(resultado.getUTCDate() + dias);
    return resultado.toISOString().slice(0, 10);
  }

  function semanaActualBogota() {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(AHORA);
    const valores = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
    const hoy = `${valores.year}-${valores.month}-${valores.day}`;
    const dia = new Date(`${hoy}T00:00:00Z`).getUTCDay();
    const lunes = sumarFecha(hoy, -((dia + 6) % 7));
    return { lunes, domingo: sumarFecha(lunes, 6) };
  }

  beforeAll(() => {
    pool = new Pool({ connectionString: env.databaseUrl });
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('crea una cita y no acepta titular, ejecutor ni origen no resueltos del cuerpo', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
        paciente_id: otroPacienteId,
        creada_por_id: otroPacienteId,
        origen: 'administrativa',
      });

      expect(respuesta.status).toBe(201);
      expect(respuesta.body.cita).toMatchObject({
        paciente_id: pacienteId,
        profesional_id: profesional.id,
        origen: 'autogestion',
        creada_por_id: pacienteId,
      });
    });
  });

  test('el administrador agenda para un titular válido y recibe 404 si no existe o está inactivo', async () => {
    await enTransaccion(async (cliente) => {
      const administradorId = await crearUsuario(cliente, 'administrador');
      const titularId = await crearUsuario(cliente, 'paciente');
      const titularInactivoId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await cliente.query('UPDATE usuarios SET activo = FALSE WHERE id = $1', [titularInactivoId]);
      const app = crearAplicacion(cliente);
      const tokenAdmin = tokenPara(administradorId);

      const valida = await agendar(app, tokenAdmin, {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
        titular_id: titularId,
      });
      const inexistente = await agendar(app, tokenAdmin, {
        profesional_id: profesional.id,
        inicio: '2026-12-07T11:00:00-05:00',
        titular_id: '999999999999999999',
      });
      const inactivo = await agendar(app, tokenAdmin, {
        profesional_id: profesional.id,
        inicio: '2026-12-07T12:00:00-05:00',
        titular_id: titularInactivoId,
      });

      expect(valida.status).toBe(201);
      expect(valida.body.cita).toMatchObject({
        paciente_id: titularId,
        creada_por_id: administradorId,
        origen: 'administrativa',
      });
      expect(inexistente.status).toBe(404);
      expect(inexistente.body.error.codigo).toBe('TITULAR_NO_ENCONTRADO');
      expect(inactivo.status).toBe(404);
      expect(inactivo.body.error.codigo).toBe('TITULAR_NO_ENCONTRADO');
    });
  });

  test('responde 400 cuando la franja no cumple las reglas de horario', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-06T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(400);
      expect(respuesta.body.error.codigo).toBe('FRANJA_INVALIDA');
    });
  });

  test('responde 401 sin sesión', async () => {
    await enTransaccion(async (cliente) => {
      const app = crearAplicacion(cliente);

      const respuesta = await request(app).post('/api/citas').send({});

      expect(respuesta.status).toBe(401);
      expect(respuesta.body.error.codigo).toBe('SESION_NO_VALIDA');
    });
  });

  test('responde 404 si el profesional está inactivo', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await cliente.query('UPDATE profesionales SET activo = FALSE WHERE id = $1', [profesional.id]);
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(404);
      expect(respuesta.body.error.codigo).toBe('PROFESIONAL_INACTIVO');
    });
  });

  test('responde 409 si la persona agenda una cita consigo misma como profesional', async () => {
    await enTransaccion(async (cliente) => {
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(profesionalUsuarioId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(409);
      expect(respuesta.body.error.codigo).toBe('TITULAR_ES_PROFESIONAL');
    });
  });

  test('responde 409 cuando una cita se cruza con otra activa', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await citasRepository.crear(cliente, {
        paciente_id: pacienteId,
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
        fin: '2026-12-07T11:00:00-05:00',
        origen: 'autogestion',
        creada_por_id: pacienteId,
      });
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(409);
      expect(respuesta.body.error.mensaje).toBe(
        'El profesional ya tiene una cita en ese horario. Elige otro horario.'
      );
    });
  });

  test('mapea a 409 el conflicto de exclusión de PostgreSQL', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await citasRepository.crear(cliente, {
        paciente_id: pacienteId,
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
        fin: '2026-12-07T11:00:00-05:00',
        origen: 'autogestion',
        creada_por_id: pacienteId,
      });
      jest.spyOn(citasRepository, 'listarActivasDelProfesional').mockResolvedValue([]);
      const app = crearAplicacion(cliente);

      const respuesta = await agendar(app, tokenPara(pacienteId), {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
      });

      expect(respuesta.status).toBe(409);
      expect(respuesta.body.error.mensaje).toBe(
        'El profesional ya tiene una cita en ese horario. Elige otro horario.'
      );
    });
  });

  test('el paciente lista solo sus citas y el administrador puede listar todas', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const administradorId = await crearUsuario(cliente, 'administrador');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await crearCita(cliente, pacienteId, profesional.id, '2026-12-07T10:00:00-05:00');
      await crearCita(cliente, otroPacienteId, profesional.id, '2026-12-07T11:00:00-05:00');
      const app = crearAplicacion(cliente);

      const propias = await consultar(app, tokenPara(pacienteId));
      const todas = await consultar(app, tokenPara(administradorId));

      expect(propias.status).toBe(200);
      expect(propias.body.datos).toHaveLength(1);
      expect(propias.body.datos[0].paciente_id).toBe(pacienteId);
      expect(propias.body).toMatchObject({ pagina: 1, limite: 50, total: 1 });
      expect(todas.status).toBe(200);
      expect(todas.body.datos).toHaveLength(2);
    });
  });

  test('el profesional lista solo sus citas asignadas y sin sesión responde 401', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const otroProfesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const otroProfesional = await crearProfesional(cliente, otroProfesionalUsuarioId);
      const { lunes } = semanaActualBogota();
      await crearCita(cliente, pacienteId, profesional.id, `${lunes}T10:00:00-05:00`);
      await crearCita(
        cliente,
        pacienteId,
        otroProfesional.id,
        `${sumarFecha(lunes, 1)}T10:00:00-05:00`
      );
      const app = crearAplicacion(cliente);

      const asignadas = await consultar(app, tokenPara(profesionalUsuarioId));
      const sinSesion = await request(app).get('/api/citas');

      expect(asignadas.status).toBe(200);
      expect(asignadas.body.datos).toHaveLength(1);
      expect(asignadas.body.datos[0].profesional_id).toBe(profesional.id);
      expect(sinSesion.status).toBe(401);
    });
  });

  test('el profesional lista y consulta sus citas como paciente además de las asignadas', async () => {
    await enTransaccion(async (cliente) => {
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const otroProfesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const otroProfesional = await crearProfesional(cliente, otroProfesionalUsuarioId);
      const citaComoPaciente = await crearCita(
        cliente,
        profesionalUsuarioId,
        otroProfesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const citaAsignada = await crearCita(
        cliente,
        otroPacienteId,
        profesional.id,
        '2026-12-07T11:00:00-05:00'
      );
      await crearCita(cliente, otroPacienteId, otroProfesional.id, '2026-12-07T12:00:00-05:00');
      const app = crearAplicacion(cliente);
      const token = tokenPara(profesionalUsuarioId);

      const listado = await consultar(app, token);
      const detalle = await consultar(app, token, `/api/citas/${citaComoPaciente.id}`);

      expect(listado.status).toBe(200);
      expect(listado.body.datos.map((cita) => cita.id)).toEqual([
        citaComoPaciente.id,
        citaAsignada.id,
      ]);
      expect(detalle.status).toBe(200);
      expect(detalle.body.cita.id).toBe(citaComoPaciente.id);
    });
  });

  test('reprograma a una franja libre y conserva la fila', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const cita = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const app = crearAplicacion(cliente);

      const respuesta = await reprogramar(app, tokenPara(pacienteId), cita.id, {
        inicio: '2026-12-07T12:00:00-05:00',
      });

      expect(respuesta.status).toBe(200);
      expect(respuesta.body.cita).toMatchObject({
        id: cita.id,
        paciente_id: pacienteId,
        profesional_id: profesional.id,
        inicio: '2026-12-07T17:00:00.000Z',
        fin: '2026-12-07T18:00:00.000Z',
      });
      await expect(citasRepository.buscarPorId(cliente, cita.id)).resolves.toMatchObject({
        inicio: new Date('2026-12-07T12:00:00-05:00'),
      });
    });
  });

  test('acepta mantener la hora, usar una hora contigua y sábado a las 19:00 de Bogotá', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const citaAnterior = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const citaContigua = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-07T12:00:00-05:00'
      );
      const citaMismaHora = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-08T10:00:00-05:00'
      );
      const citaSabado = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-09T10:00:00-05:00'
      );
      const app = crearAplicacion(cliente);
      const token = tokenPara(pacienteId);

      const contigua = await reprogramar(app, token, citaContigua.id, {
        inicio: '2026-12-07T11:00:00-05:00',
      });
      const mismaHora = await reprogramar(app, token, citaMismaHora.id, {
        inicio: '2026-12-08T10:00:00-05:00',
      });
      const sabado19 = await reprogramar(app, token, citaSabado.id, {
        inicio: '2026-12-12T19:00:00-05:00',
      });

      expect(contigua.status).toBe(200);
      expect(contigua.body.cita.id).toBe(citaContigua.id);
      expect(mismaHora.status).toBe(200);
      expect(mismaHora.body.cita.inicio).toBe('2026-12-08T15:00:00.000Z');
      expect(sabado19.status).toBe(200);
      expect(sabado19.body.cita.inicio).toBe('2026-12-13T00:00:00.000Z');
      expect(citaAnterior.estado).toBe('activa');
    });
  });

  test('rechaza cruces, franjas inválidas, citas canceladas y profesionales sin motivo', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const ocupada = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const porMover = await crearCita(
        cliente,
        await crearUsuario(cliente, 'paciente'),
        profesional.id,
        '2026-12-07T12:00:00-05:00'
      );
      const cancelada = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-08T10:00:00-05:00'
      );
      await citasRepository.cancelar(cliente, {
        id: cancelada.id,
        cancelada_por_id: pacienteId,
        motivo_cancelacion: 'Prueba de cita cancelada',
      });
      const franjaInvalida = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-09T10:00:00-05:00'
      );
      const citaProfesional = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-10T10:00:00-05:00'
      );
      const app = crearAplicacion(cliente);

      const cruce = await reprogramar(app, tokenPara(porMover.paciente_id), porMover.id, {
        inicio: '2026-12-07T10:00:00-05:00',
      });
      const domingo = await reprogramar(app, tokenPara(pacienteId), franjaInvalida.id, {
        inicio: '2026-12-06T10:00:00-05:00',
      });
      const citaYaCancelada = await reprogramar(app, tokenPara(pacienteId), cancelada.id, {
        inicio: '2026-12-08T12:00:00-05:00',
      });
      const sinMotivoProfesional = await reprogramar(
        app,
        tokenPara(profesionalUsuarioId),
        citaProfesional.id,
        { inicio: '2026-12-10T12:00:00-05:00' }
      );

      expect(cruce.status).toBe(409);
      expect(cruce.body.error.mensaje).toBe(
        'El profesional ya tiene una cita en ese horario. Elige otro horario.'
      );
      expect(domingo.status).toBe(400);
      expect(domingo.body.error.codigo).toBe('FRANJA_INVALIDA');
      expect(citaYaCancelada.status).toBe(409);
      expect(citaYaCancelada.body.error.codigo).toBe('CITA_CANCELADA');
      expect(sinMotivoProfesional.status).toBe(400);
      expect(ocupada.estado).toBe('activa');
    });
  });

  test('devuelve 404 para citas ajenas o inexistentes y 401 sin sesión', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const ajena = await crearCita(
        cliente,
        otroPacienteId,
        profesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const app = crearAplicacion(cliente);
      const token = tokenPara(pacienteId);

      const ajenaRespuesta = await reprogramar(app, token, ajena.id, {
        inicio: '2026-12-07T12:00:00-05:00',
      });
      const inexistente = await reprogramar(app, token, '999999999999999999', {
        inicio: '2026-12-07T12:00:00-05:00',
      });
      const idInvalido = await reprogramar(app, token, 'no-id', {
        inicio: '2026-12-07T12:00:00-05:00',
      });
      const sinSesion = await request(app)
        .patch(`/api/citas/${ajena.id}/reprogramar`)
        .send({ inicio: '2026-12-07T12:00:00-05:00' });

      expect(ajenaRespuesta.status).toBe(404);
      expect(ajenaRespuesta.body.error.codigo).toBe('CITA_NO_ENCONTRADA');
      expect(inexistente.status).toBe(404);
      expect(idInvalido.status).toBe(400);
      expect(sinSesion.status).toBe(401);
    });
  });

  test('cancela sin borrar, guarda los datos y libera el horario para otra cita', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const cita = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const app = crearAplicacion(cliente);
      const token = tokenPara(pacienteId);

      const sinMotivo = await cancelar(app, token, cita.id, {});
      const motivoEnBlanco = await cancelar(app, token, cita.id, { motivo: '   ' });
      const respuesta = await cancelar(app, token, cita.id, {
        motivo: '  Cambio de planes  ',
      });
      const filaPersistida = await citasRepository.buscarPorId(cliente, cita.id);
      const nuevaCita = await agendar(app, token, {
        profesional_id: profesional.id,
        inicio: '2026-12-07T10:00:00-05:00',
      });
      const repetida = await cancelar(app, token, cita.id, {
        motivo: 'Cancelación repetida',
      });

      expect(sinMotivo.status).toBe(400);
      expect(motivoEnBlanco.status).toBe(400);
      expect(respuesta.status).toBe(200);
      expect(respuesta.body.cita).toMatchObject({
        id: cita.id,
        estado: 'cancelada',
        cancelada_por_id: pacienteId,
        motivo_cancelacion: 'Cambio de planes',
      });
      expect(respuesta.body.cita.cancelada_en).toBeTruthy();
      expect(filaPersistida).toMatchObject({
        id: cita.id,
        estado: 'cancelada',
        cancelada_por_id: pacienteId,
        motivo_cancelacion: 'Cambio de planes',
      });
      expect(nuevaCita.status).toBe(201);
      expect(nuevaCita.body.cita.estado).toBe('activa');
      expect(repetida.status).toBe(409);
      expect(repetida.body.error.codigo).toBe('CITA_YA_CANCELADA');
    });
  });

  test('el profesional titular puede reprogramar y cancelar su cita como paciente', async () => {
    await enTransaccion(async (cliente) => {
      const profesionalTitularId = await crearUsuario(cliente, 'profesional');
      const otroProfesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const cita = await crearCita(
        cliente,
        profesionalTitularId,
        otroProfesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const app = crearAplicacion(cliente);
      const token = tokenPara(profesionalTitularId);

      const reprogramada = await reprogramar(app, token, cita.id, {
        inicio: '2026-12-07T12:00:00-05:00',
      });
      const cancelada = await cancelar(app, token, cita.id, {
        motivo: 'Cambio de planes',
      });

      expect(reprogramada.status).toBe(200);
      expect(reprogramada.body.cita.id).toBe(cita.id);
      expect(reprogramada.body.cita.inicio).toBe('2026-12-07T17:00:00.000Z');
      expect(cancelada.status).toBe(200);
      expect(cancelada.body.cita).toMatchObject({
        id: cita.id,
        paciente_id: profesionalTitularId,
        estado: 'cancelada',
        motivo_cancelacion: 'Cambio de planes',
      });
    });
  });

  test('cancelar responde 404 para cita ajena o inexistente y 401 sin sesión', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const ajena = await crearCita(
        cliente,
        otroPacienteId,
        profesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const app = crearAplicacion(cliente);
      const token = tokenPara(pacienteId);

      const respuestaAjena = await cancelar(app, token, ajena.id, { motivo: 'No corresponde' });
      const inexistente = await cancelar(
        app,
        token,
        '999999999999999999',
        { motivo: 'No existe' }
      );
      const idInvalido = await cancelar(app, token, 'no-id', { motivo: 'No corresponde' });
      const sinSesion = await request(app)
        .post(`/api/citas/${ajena.id}/cancelacion`)
        .send({ motivo: 'No corresponde' });

      expect(respuestaAjena.status).toBe(404);
      expect(respuestaAjena.body.error.codigo).toBe('CITA_NO_ENCONTRADA');
      expect(inexistente.status).toBe(404);
      expect(idInvalido.status).toBe(400);
      expect(sinSesion.status).toBe(401);
    });
  });

  test('filtra el listado por rango de inicio y rechaza un rango invertido', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      await crearCita(cliente, pacienteId, profesional.id, '2026-12-07T10:00:00-05:00');
      await crearCita(cliente, pacienteId, profesional.id, '2026-12-07T11:00:00-05:00');
      const app = crearAplicacion(cliente);

      const filtradas = await request(app)
        .get('/api/citas')
        .query({ desde: '2026-12-07T15:00:00Z', hasta: '2026-12-07T15:59:59Z' })
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);
      const rangoInvalido = await request(app)
        .get('/api/citas')
        .query({ desde: '2026-12-07T16:00:00Z', hasta: '2026-12-07T15:00:00Z' })
        .set('Authorization', `Bearer ${tokenPara(pacienteId)}`);

      expect(filtradas.status).toBe(200);
      expect(filtradas.body.datos).toHaveLength(1);
      expect(rangoInvalido.status).toBe(400);
    });
  });

  test('el listado pagina por defecto, rechaza límite mayor a 100 y devuelve la segunda página', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const primerInicio = Date.parse('2026-12-07T15:00:00Z');
      for (let indice = 0; indice < 51; indice += 1) {
        await crearCita(
          cliente,
          pacienteId,
          profesional.id,
          new Date(primerInicio + indice * 24 * 60 * 60 * 1000).toISOString()
        );
      }
      const app = crearAplicacion(cliente);
      const token = tokenPara(pacienteId);

      const porDefecto = await consultar(app, token);
      const limiteExcesivo = await request(app)
        .get('/api/citas')
        .query({ limite: 101 })
        .set('Authorization', `Bearer ${token}`);
      const segundaPagina = await request(app)
        .get('/api/citas')
        .query({ limite: 25, pagina: 2 })
        .set('Authorization', `Bearer ${token}`);

      expect(porDefecto.status).toBe(200);
      expect(porDefecto.body).toMatchObject({ pagina: 1, limite: 50, total: 51 });
      expect(porDefecto.body.datos).toHaveLength(50);
      expect(limiteExcesivo.status).toBe(400);
      expect(segundaPagina.status).toBe(200);
      expect(segundaPagina.body).toMatchObject({ pagina: 2, limite: 25, total: 51 });
      expect(segundaPagina.body.datos).toHaveLength(25);
      expect(segundaPagina.body.datos[0].id).toBe(porDefecto.body.datos[25].id);
    });
  });

  test('detalle: propia 200, ajena e inexistente 404, identificador inválido 400', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const otroPacienteId = await crearUsuario(cliente, 'paciente');
      const profesional = await crearProfesional(
        cliente,
        await crearUsuario(cliente, 'profesional')
      );
      const propia = await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        '2026-12-07T10:00:00-05:00'
      );
      const ajena = await crearCita(
        cliente,
        otroPacienteId,
        profesional.id,
        '2026-12-07T11:00:00-05:00'
      );
      const app = crearAplicacion(cliente);
      const token = tokenPara(pacienteId);

      const respuestaPropia = await consultar(app, token, `/api/citas/${propia.id}`);
      const respuestaAjena = await consultar(app, token, `/api/citas/${ajena.id}`);
      const inexistente = await consultar(app, token, '/api/citas/999999999999999999');
      const idInvalido = await consultar(app, token, '/api/citas/no-id');

      expect(respuestaPropia.status).toBe(200);
      expect(respuestaPropia.body.cita.id).toBe(propia.id);
      expect(respuestaAjena.status).toBe(404);
      expect(respuestaAjena.body.error.codigo).toBe('CITA_NO_ENCONTRADA');
      expect(inexistente.status).toBe(404);
      expect(idInvalido.status).toBe(400);
    });
  });

  test('el cronograma solo muestra las citas asignadas al profesional autenticado', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const otroProfesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const administradorId = await crearUsuario(cliente, 'administrador');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const otroProfesional = await crearProfesional(cliente, otroProfesionalUsuarioId);
      const { lunes } = semanaActualBogota();
      await crearCita(cliente, pacienteId, profesional.id, `${lunes}T10:00:00-05:00`);
      await crearCita(
        cliente,
        pacienteId,
        otroProfesional.id,
        `${sumarFecha(lunes, 1)}T10:00:00-05:00`
      );
      await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        `${sumarFecha(lunes, 7)}T10:00:00-05:00`
      );
      const app = crearAplicacion(cliente);
      const listar = jest.spyOn(citasRepository, 'listar');

      const respuesta = await consultar(app, tokenPara(profesionalUsuarioId), '/api/cronograma');
      const paciente = await consultar(app, tokenPara(pacienteId), '/api/cronograma');
      const administrador = await consultar(app, tokenPara(administradorId), '/api/cronograma');
      const sinSesion = await request(app).get('/api/cronograma');

      expect(respuesta.status).toBe(200);
      expect(respuesta.body.citas).toHaveLength(1);
      expect(respuesta.body.citas[0].profesional_id).toBe(profesional.id);
      expect(listar).toHaveBeenCalledWith(
        cliente,
        expect.objectContaining({
          profesionalUsuarioId,
          incluirCitasComoPaciente: false,
          hastaExclusiva: true,
          limite: null,
        })
      );
      expect(paciente.status).toBe(403);
      expect(administrador.status).toBe(403);
      expect(sinSesion.status).toBe(401);
    });
  });

  test('el cronograma usa la semana de Bogotá y valida rangos explícitos de hasta 31 días', async () => {
    await enTransaccion(async (cliente) => {
      const pacienteId = await crearUsuario(cliente, 'paciente');
      const profesionalUsuarioId = await crearUsuario(cliente, 'profesional');
      const profesional = await crearProfesional(cliente, profesionalUsuarioId);
      const { lunes } = semanaActualBogota();
      await crearCita(cliente, pacienteId, profesional.id, `${lunes}T10:00:00-05:00`);
      await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        `${sumarFecha(lunes, 2)}T10:00:00-05:00`
      );
      await crearCita(
        cliente,
        pacienteId,
        profesional.id,
        `${sumarFecha(lunes, 7)}T10:00:00-05:00`
      );
      const app = crearAplicacion(cliente);
      const token = tokenPara(profesionalUsuarioId);
      const semana = await consultar(app, token, '/api/cronograma');
      const rangoValido = await request(app)
        .get('/api/cronograma')
        .query({ desde: lunes, hasta: sumarFecha(lunes, 2) })
        .set('Authorization', `Bearer ${token}`);
      const rangoInvertido = await request(app)
        .get('/api/cronograma')
        .query({ desde: sumarFecha(lunes, 2), hasta: lunes })
        .set('Authorization', `Bearer ${token}`);
      const rangoExtenso = await request(app)
        .get('/api/cronograma')
        .query({ desde: lunes, hasta: sumarFecha(lunes, 31) })
        .set('Authorization', `Bearer ${token}`);

      expect(semana.status).toBe(200);
      expect(semana.body.citas).toHaveLength(2);
      expect(rangoValido.status).toBe(200);
      expect(rangoValido.body.citas).toHaveLength(2);
      expect(rangoInvertido.status).toBe(400);
      expect(rangoExtenso.status).toBe(400);
    });
  });
});
