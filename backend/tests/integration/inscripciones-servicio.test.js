/* Prueba de interacción del servicio de inscripciones con la base real
   (servicio → repositorios → PostgreSQL). Los casos de negocio están en tests/unit.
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

describeConBase('Servicio de inscripciones con la base real', () => {
  const prefijo = `8${crypto.randomInt(10 ** 8).toString().padStart(8, '0')}`;
  const usuarioIds = [];
  const eventoIds = [];
  let siguienteUsuario = 0;
  let pool;
  let servicio;
  let adminId;

  async function crearUsuario(rol) {
    const numero = `${prefijo}${String(siguienteUsuario++).padStart(3, '0')}`;
    const { rows } = await pool.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo
       ) VALUES ('CC', $1, 'Persona Prueba', '1990-01-01', $2, 'hash-de-prueba', $3, 'estudiante')
       RETURNING id`,
      [numero, `servicio.${numero}@example.test`, rol]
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

  function inscribir(eventoId, titularId) {
    return servicio.inscribirse({ eventoId, titularId, ejecutadaPorId: titularId, origen: 'autogestion' });
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: env.databaseUrl });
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

  test('guarda la inscripción, ocupa el último cupo y rechaza la siguiente', async () => {
    const eventoId = await crearEvento(1);
    const anaId = await crearUsuario('paciente');
    const luisId = await crearUsuario('paciente');

    const inscripcion = await inscribir(eventoId, anaId);
    expect(inscripcion).toMatchObject({
      evento_id: eventoId,
      usuario_id: anaId,
      estado: 'activa',
      origen: 'autogestion',
      inscrita_por_id: anaId,
    });

    await expect(inscribir(eventoId, luisId)).rejects.toMatchObject({ codigo: 'CUPOS_AGOTADOS' });
    await expect(inscribir(eventoId, anaId)).rejects.toMatchObject({ codigo: 'INSCRIPCION_DUPLICADA' });

    const { rows } = await pool.query('SELECT usuario_id FROM inscripciones WHERE evento_id = $1', [eventoId]);
    expect(rows).toEqual([{ usuario_id: anaId }]);
  });

  test('cancelar conserva la fila, libera el cupo y permite volver a inscribirse', async () => {
    const eventoId = await crearEvento(1);
    const anaId = await crearUsuario('paciente');
    const luisId = await crearUsuario('paciente');

    const deAna = await inscribir(eventoId, anaId);
    const cancelada = await servicio.cancelarInscripcion({ inscripcionId: deAna.id, solicitante: { id: anaId, rol: 'paciente' } });
    expect(cancelada).toMatchObject({ id: deAna.id, estado: 'cancelada', cancelada_por_id: anaId });
    expect(cancelada.cancelada_en).toBeInstanceOf(Date);

    await expect(servicio.cancelarInscripcion({ inscripcionId: deAna.id, solicitante: { id: anaId, rol: 'paciente' } }))
      .rejects.toMatchObject({ codigo: 'INSCRIPCION_YA_CANCELADA' });

    // El cupo quedó libre para otra persona; luego Luis cancela y Ana vuelve a inscribirse.
    const deLuis = await inscribir(eventoId, luisId);
    await servicio.cancelarInscripcion({ inscripcionId: deLuis.id, solicitante: { id: luisId, rol: 'paciente' } });
    await expect(inscribir(eventoId, anaId)).resolves.toMatchObject({ estado: 'activa' });

    const { rows } = await pool.query(
      'SELECT usuario_id, estado FROM inscripciones WHERE evento_id = $1 ORDER BY creada_en, id',
      [eventoId]
    );
    expect(rows).toEqual([
      { usuario_id: anaId, estado: 'cancelada' },
      { usuario_id: luisId, estado: 'cancelada' },
      { usuario_id: anaId, estado: 'activa' },
    ]);
  });

  test('con el evento cancelado, la inscripción no se modifica', async () => {
    const eventoId = await crearEvento(5);
    const anaId = await crearUsuario('paciente');
    const deAna = await inscribir(eventoId, anaId);
    await pool.query(`UPDATE eventos SET estado = 'cancelado' WHERE id = $1`, [eventoId]);

    await expect(servicio.cancelarInscripcion({ inscripcionId: deAna.id, solicitante: { id: anaId, rol: 'paciente' } }))
      .rejects.toMatchObject({ status: 409, message: 'Este evento fue cancelado.' });

    const { rows } = await pool.query(
      'SELECT estado, cancelada_por_id, cancelada_en FROM inscripciones WHERE id = $1',
      [deAna.id]
    );
    expect(rows).toEqual([{ estado: 'activa', cancelada_por_id: null, cancelada_en: null }]);
  });
});
