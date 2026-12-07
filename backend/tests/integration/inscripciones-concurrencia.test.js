/* Prueba de concurrencia de inscripciones (tarea 6, riesgo R1).
   Lanza inscripciones simultáneas, cada una con su propia conexión, y comprueba que
   el bloqueo del evento (regla 3) y el índice único (regla 4) no dejan pasar de más.
   El servicio confirma sus transacciones, así que cada ejecución usa documentos únicos
   y borra lo que creó al terminar. Requiere `npm run migrate`. */
const crypto = require('crypto');
const { Pool } = require('pg');
const { env } = require('../../src/config/env');
const { crearServicioInscripciones } = require('../../src/services/inscripciones');

const hayBase = Boolean(env.databaseUrl);
if (!hayBase && process.env.CI) {
  throw new Error('En CI debe existir DATABASE_URL para la prueba de concurrencia.');
}
const describeConBase = hayBase ? describe : describe.skip;

jest.setTimeout(60000);

// Varias rondas: una sola podría pasar por suerte si una petición termina antes de que empiece la otra.
const RONDAS = 5;

describeConBase('Concurrencia de inscripciones', () => {
  const prefijo = `7${crypto.randomInt(10 ** 8).toString().padStart(8, '0')}`;
  const usuarioIds = [];
  const eventoIds = [];
  let siguienteUsuario = 0;
  let pool;
  let servicio;
  let adminId;

  // El contador avanza antes de esperar a la base, así que sirve al crear en paralelo.
  async function crearUsuario(rol) {
    const numero = `${prefijo}${String(siguienteUsuario++).padStart(3, '0')}`;
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', $1, 'Persona Prueba', '1990-01-01', $2, 'hash-de-prueba', $3, 'estudiante')
       RETURNING id`,
      [numero, `concurrencia.${numero}@example.test`, rol]
    );
    usuarioIds.push(rows[0].id);
    return rows[0].id;
  }

  async function crearEvento(cupos) {
    const { rows } = await pool.query(
      `INSERT INTO eventos (nombre, fecha_hora, cupos, creado_por_id)
       VALUES ('Taller de prueba', '2099-01-01T10:00:00-05:00', $1, $2) RETURNING id`,
      [cupos, adminId]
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

  function inscribir(eventoId, titularId) {
    return servicio.inscribirse({ eventoId, titularId, ejecutadaPorId: titularId, origen: 'autogestion' });
  }

  // allSettled en lugar de all: se necesita ver la aceptada y la rechazada.
  function aLaVez(...intentos) {
    return Promise.allSettled(intentos.map((intento) => intento()));
  }

  beforeAll(async () => {
    // Al menos dos conexiones, para que cada inscripción tenga la suya.
    pool = new Pool({ connectionString: env.databaseUrl, max: 4 });
    servicio = crearServicioInscripciones({ pool });
    adminId = await crearUsuario('administrador');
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

  test('queda un cupo y dos personas se inscriben a la vez: entra una y la otra se rechaza', async () => {
    for (let ronda = 0; ronda < RONDAS; ronda++) {
      const eventoId = await crearEvento(1);
      const [anaId, luisId] = await Promise.all([crearUsuario('paciente'), crearUsuario('paciente')]);

      const resultados = await aLaVez(() => inscribir(eventoId, anaId), () => inscribir(eventoId, luisId));

      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const [rechazo] = resultados.filter((r) => r.status === 'rejected');
      expect(rechazo.reason).toMatchObject({
        status: 409,
        codigo: 'CUPOS_AGOTADOS',
        message: 'Este evento ya no tiene cupos disponibles.',
      });
      expect(await activasDe(eventoId)).toBe(1);
    }
  });

  test('la misma persona se inscribe dos veces a la vez: queda una sola inscripción', async () => {
    for (let ronda = 0; ronda < RONDAS; ronda++) {
      const eventoId = await crearEvento(20);
      const anaId = await crearUsuario('paciente');

      const resultados = await aLaVez(() => inscribir(eventoId, anaId), () => inscribir(eventoId, anaId));

      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const [rechazo] = resultados.filter((r) => r.status === 'rejected');
      expect(rechazo.reason).toMatchObject({
        status: 409,
        codigo: 'INSCRIPCION_DUPLICADA',
        message: 'Ya tienes una inscripción activa en este evento.',
      });
      expect(await activasDe(eventoId)).toBe(1);
    }
  });
});
