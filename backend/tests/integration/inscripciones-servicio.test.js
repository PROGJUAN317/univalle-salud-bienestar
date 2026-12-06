/* Pruebas del servicio de inscripciones.
   El servicio abre sus propias transacciones, así que los datos se confirman de verdad:
   cada ejecución usa documentos únicos y borra lo que creó al terminar.
   Requiere que `npm run migrate` haya creado el esquema de prueba. */
const crypto = require('crypto');
const { Pool } = require('pg');
const { env } = require('../../src/config/env');
const { crearServicioInscripciones } = require('../../src/services/inscripciones');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para las pruebas del servicio.');
}
const describeConBase = hayBase ? describe : describe.skip;

jest.setTimeout(30000);

describeConBase('Servicio de inscripciones', () => {
  const prefijo = `8${crypto.randomInt(10 ** 8).toString().padStart(8, '0')}`;
  const usuarioIds = [];
  const eventoIds = [];
  let pool;
  let servicio;
  let admin;
  let ana;
  let luis;

  // El contador avanza antes de esperar a la base, así que sirve también al crear en paralelo.
  let siguienteUsuario = 0;
  async function crearUsuario(rol, { activo = true } = {}) {
    const numero = `${prefijo}${String(siguienteUsuario++).padStart(3, '0')}`;
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo, activo
       ) VALUES ('CC', $1, 'Persona Prueba', '1990-01-01', $2, 'hash-de-prueba', $3, 'estudiante', $4)
       RETURNING id, rol`,
      [numero, `servicio.${numero}@example.test`, rol, activo]
    );
    usuarioIds.push(rows[0].id);
    return rows[0];
  }

  async function crearEvento({ cupos = 20, estado = 'activo', fecha_hora = '2099-01-01T10:00:00-05:00' } = {}) {
    const { rows } = await pool.query(
      `INSERT INTO eventos (nombre, fecha_hora, cupos, estado, creado_por_id)
       VALUES ('Taller de prueba', $1, $2, $3, $4) RETURNING id`,
      [fecha_hora, cupos, estado, admin.id]
    );
    eventoIds.push(rows[0].id);
    return rows[0].id;
  }

  async function activasDe(eventoId) {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS total FROM inscripciones WHERE evento_id = $1 AND estado = 'activa'`,
      [eventoId]
    );
    return rows[0].total;
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl, max: 10 });
    servicio = crearServicioInscripciones({ pool });
    admin = await crearUsuario('administrador');
    ana = await crearUsuario('paciente');
    luis = await crearUsuario('paciente');
  });

  afterAll(async () => {
    if (eventoIds.length) {
      await pool.query('DELETE FROM inscripciones WHERE evento_id = ANY($1)', [eventoIds]);
      await pool.query('DELETE FROM eventos WHERE id = ANY($1)', [eventoIds]);
    }
    if (usuarioIds.length) {
      await pool.query('DELETE FROM usuarios WHERE id = ANY($1)', [usuarioIds]);
    }
    await pool.end();
  });

  describe('inscribirse', () => {
    test('válido: la persona se inscribe a sí misma como autogestión', async () => {
      const eventoId = await crearEvento();
      const inscripcion = await servicio.inscribirse(ana, { eventoId });
      expect(inscripcion).toMatchObject({
        evento_id: eventoId,
        usuario_id: ana.id,
        estado: 'activa',
        origen: 'autogestion',
        inscrita_por_id: ana.id,
      });
    });

    test('válido: el administrador inscribe a otra persona como inscripción administrativa', async () => {
      const eventoId = await crearEvento();
      const inscripcion = await servicio.inscribirse(admin, { eventoId, titularId: luis.id });
      expect(inscripcion).toMatchObject({
        usuario_id: luis.id,
        origen: 'administrativa',
        inscrita_por_id: admin.id,
      });
    });

    test('límite: acepta la inscripción que ocupa el último cupo', async () => {
      const eventoId = await crearEvento({ cupos: 2 });
      await servicio.inscribirse(ana, { eventoId });
      await expect(servicio.inscribirse(luis, { eventoId })).resolves.toMatchObject({ estado: 'activa' });
      expect(await activasDe(eventoId)).toBe(2);
    });

    test('límite: las inscripciones canceladas no ocupan cupo', async () => {
      const eventoId = await crearEvento({ cupos: 1 });
      const deAna = await servicio.inscribirse(ana, { eventoId });
      await servicio.cancelar(ana, deAna.id);
      await expect(servicio.inscribirse(luis, { eventoId })).resolves.toMatchObject({ estado: 'activa' });
    });

    test('límite: permite volver a inscribirse después de cancelar', async () => {
      const eventoId = await crearEvento();
      const primera = await servicio.inscribirse(ana, { eventoId });
      await servicio.cancelar(ana, primera.id);
      const segunda = await servicio.inscribirse(ana, { eventoId });
      expect(segunda.id).not.toBe(primera.id);
      expect(segunda.estado).toBe('activa');
    });

    test('rechazo: sin cupos responde 409 CUPOS_AGOTADOS y no guarda nada', async () => {
      const eventoId = await crearEvento({ cupos: 1 });
      await servicio.inscribirse(ana, { eventoId });
      await expect(servicio.inscribirse(luis, { eventoId })).rejects.toMatchObject({
        status: 409,
        codigo: 'CUPOS_AGOTADOS',
        message: 'Este evento ya no tiene cupos disponibles.',
      });
      expect(await activasDe(eventoId)).toBe(1);
    });

    test('rechazo: una inscripción activa repetida responde 409 INSCRIPCION_DUPLICADA', async () => {
      const eventoId = await crearEvento();
      await servicio.inscribirse(ana, { eventoId });
      await expect(servicio.inscribirse(ana, { eventoId })).rejects.toMatchObject({
        status: 409,
        codigo: 'INSCRIPCION_DUPLICADA',
        message: 'Ya tienes una inscripción activa en este evento.',
      });
      expect(await activasDe(eventoId)).toBe(1);
    });

    test('rechazo: el duplicado de una inscripción administrativa habla de la otra persona', async () => {
      const eventoId = await crearEvento();
      await servicio.inscribirse(luis, { eventoId });
      await expect(servicio.inscribirse(admin, { eventoId, titularId: luis.id })).rejects.toMatchObject({
        status: 409,
        codigo: 'INSCRIPCION_DUPLICADA',
        message: 'Esta persona ya tiene una inscripción activa en este evento.',
      });
    });

    test.each([
      ['no existe', '-1'],
      ['tiene un id inválido', 'abc'],
    ])('rechazo: un evento que %s responde 404 EVENTO_NO_ENCONTRADO', async (_caso, eventoId) => {
      await expect(servicio.inscribirse(ana, { eventoId })).rejects.toMatchObject({
        status: 404,
        codigo: 'EVENTO_NO_ENCONTRADO',
      });
    });

    test('rechazo: un evento cancelado responde 409 EVENTO_NO_DISPONIBLE', async () => {
      const eventoId = await crearEvento({ estado: 'cancelado' });
      await expect(servicio.inscribirse(ana, { eventoId })).rejects.toMatchObject({
        status: 409,
        codigo: 'EVENTO_NO_DISPONIBLE',
        message: 'Este evento fue cancelado.',
      });
      expect(await activasDe(eventoId)).toBe(0);
    });

    test('rechazo: un evento que ya ocurrió responde 409 EVENTO_NO_DISPONIBLE', async () => {
      const eventoId = await crearEvento({ fecha_hora: '2000-01-01T10:00:00-05:00' });
      await expect(servicio.inscribirse(ana, { eventoId })).rejects.toMatchObject({
        status: 409,
        codigo: 'EVENTO_NO_DISPONIBLE',
        message: 'Este evento ya ocurrió.',
      });
    });

    test('rechazo: un paciente no puede inscribir a otra persona', async () => {
      const eventoId = await crearEvento();
      await expect(servicio.inscribirse(ana, { eventoId, titularId: luis.id })).rejects.toMatchObject({
        status: 403,
        codigo: 'TITULAR_NO_PERMITIDO',
      });
      expect(await activasDe(eventoId)).toBe(0);
    });

    test('rechazo: el administrador no puede inscribir a alguien inexistente o inactivo', async () => {
      const eventoId = await crearEvento();
      const inactivo = await crearUsuario('paciente', { activo: false });
      for (const titularId of ['999999999999', inactivo.id]) {
        await expect(servicio.inscribirse(admin, { eventoId, titularId })).rejects.toMatchObject({
          status: 404,
          codigo: 'TITULAR_NO_ENCONTRADO',
        });
      }
      expect(await activasDe(eventoId)).toBe(0);
    });

    test('concurrencia: varias personas piden el último cupo y solo entra una', async () => {
      const eventoId = await crearEvento({ cupos: 1 });
      const personas = await Promise.all([1, 2, 3, 4, 5].map(() => crearUsuario('paciente')));

      const resultados = await Promise.allSettled(
        personas.map((persona) => servicio.inscribirse(persona, { eventoId }))
      );

      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rechazos = resultados.filter((r) => r.status === 'rejected');
      expect(rechazos).toHaveLength(4);
      rechazos.forEach((r) => expect(r.reason.codigo).toBe('CUPOS_AGOTADOS'));
      expect(await activasDe(eventoId)).toBe(1);
    });

    test('concurrencia: la misma persona repite la petición y queda una sola inscripción', async () => {
      const eventoId = await crearEvento();

      const resultados = await Promise.allSettled(
        [1, 2, 3].map(() => servicio.inscribirse(ana, { eventoId }))
      );

      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      resultados
        .filter((r) => r.status === 'rejected')
        .forEach((r) => expect(r.reason.codigo).toBe('INSCRIPCION_DUPLICADA'));
      expect(await activasDe(eventoId)).toBe(1);
    });
  });

  describe('cancelar', () => {
    test('válido: la persona cancela su inscripción y queda registrado quién y cuándo', async () => {
      const eventoId = await crearEvento();
      const inscripcion = await servicio.inscribirse(ana, { eventoId });
      await expect(servicio.cancelar(ana, inscripcion.id)).resolves.toMatchObject({
        id: inscripcion.id,
        estado: 'cancelada',
        cancelada_por_id: ana.id,
        cancelada_en: expect.any(Date),
      });
    });

    test('válido: el administrador cancela la inscripción de otra persona', async () => {
      const eventoId = await crearEvento();
      const inscripcion = await servicio.inscribirse(luis, { eventoId });
      await expect(servicio.cancelar(admin, inscripcion.id)).resolves.toMatchObject({
        estado: 'cancelada',
        cancelada_por_id: admin.id,
      });
    });

    test('rechazo: la inscripción de otra persona responde 404, como si no existiera', async () => {
      const eventoId = await crearEvento();
      const deLuis = await servicio.inscribirse(luis, { eventoId });
      await expect(servicio.cancelar(ana, deLuis.id)).rejects.toMatchObject({
        status: 404,
        codigo: 'INSCRIPCION_NO_ENCONTRADA',
      });
      expect(await activasDe(eventoId)).toBe(1);
    });

    test.each([
      ['no existe', '-1'],
      ['tiene un id inválido', 'abc'],
    ])('rechazo: una inscripción que %s responde 404', async (_caso, id) => {
      await expect(servicio.cancelar(ana, id)).rejects.toMatchObject({
        status: 404,
        codigo: 'INSCRIPCION_NO_ENCONTRADA',
      });
    });

    test('rechazo: cancelar dos veces responde 409 y conserva la primera cancelación', async () => {
      const eventoId = await crearEvento();
      const inscripcion = await servicio.inscribirse(luis, { eventoId });
      const primera = await servicio.cancelar(luis, inscripcion.id);
      await expect(servicio.cancelar(admin, inscripcion.id)).rejects.toMatchObject({
        status: 409,
        codigo: 'INSCRIPCION_YA_CANCELADA',
      });
      const { rows } = await pool.query('SELECT cancelada_por_id FROM inscripciones WHERE id = $1', [
        inscripcion.id,
      ]);
      expect(rows[0].cancelada_por_id).toBe(primera.cancelada_por_id);
    });
  });
});
