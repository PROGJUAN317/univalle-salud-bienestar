const path = require('path');
const { Pool } = require('pg');
const { crear, cancelar, buscarPorId } = require('../../src/repositories/citas');
const { ConflictoDeHorario } = require('../../src/errors/conflicto-de-horario');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

afterAll(async () => {
  await pool.end();
});

// Las pruebas que esperan un error de PostgreSQL terminan ahí: su transacción queda abortada hasta este ROLLBACK.
async function enTransaccion(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await fn(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

async function crearUsuario(client, n, rol) {
  const res = await client.query(
    `INSERT INTO usuarios
       (tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
        correo, contrasena_hash, rol, vinculo)
     VALUES ('CC', $1, 'Usuario de prueba', '1990-01-01',
             $2, 'hash-de-prueba', $3, 'trabajador')
     RETURNING id`,
    [`9980000${n}`, `citas-repositorio-${n}@example.test`, rol]
  );
  return res.rows[0].id;
}

async function crearPaciente(client, n) {
  return crearUsuario(client, n, 'paciente');
}

async function crearProfesional(client, n) {
  const usuarioId = await crearUsuario(client, n, 'profesional');
  const res = await client.query(
    `INSERT INTO profesionales (usuario_id, especialidad)
     VALUES ($1, 'psicologia')
     RETURNING id`,
    [usuarioId]
  );
  return res.rows[0].id;
}

async function crearAdministrador(client, n) {
  return crearUsuario(client, n, 'administrador');
}

async function datosBase(client, n) {
  return {
    paciente_id: await crearPaciente(client, n),
    profesional_id: await crearProfesional(client, n + 1),
    creada_por_id: await crearAdministrador(client, n + 2),
  };
}

function datosCita(base, cambios = {}) {
  return {
    ...base,
    inicio: '2026-12-07T10:00:00-05:00',
    fin: '2026-12-07T11:00:00-05:00',
    origen: 'administrativa',
    ...cambios,
  };
}

describe('repositorio de citas', () => {
  test('crear y buscarPorId devuelven la fila completa con BIGINT como texto', async () => {
    await enTransaccion(async (client) => {
      const base = await datosBase(client, 1);
      const datos = datosCita(base, { motivo: 'Consulta de prueba' });
      const cita = await crear(client, datos);
      const encontrada = await buscarPorId(client, cita.id);

      expect(Object.keys(cita).sort()).toEqual([
        'cancelada_en',
        'cancelada_por_id',
        'creada_por_id',
        'creado_en',
        'estado',
        'fin',
        'id',
        'inicio',
        'motivo',
        'motivo_cancelacion',
        'origen',
        'paciente_id',
        'profesional_id',
      ].sort());
      expect(cita).toMatchObject({
        id: expect.any(String),
        paciente_id: base.paciente_id,
        profesional_id: base.profesional_id,
        motivo: 'Consulta de prueba',
        estado: 'activa',
        origen: 'administrativa',
        creada_por_id: base.creada_por_id,
        cancelada_por_id: null,
        cancelada_en: null,
        motivo_cancelacion: null,
      });
      expect(cita.inicio.getTime()).toBe(Date.parse(datos.inicio));
      expect(cita.fin.getTime()).toBe(Date.parse(datos.fin));
      expect(cita.creado_en).toBeInstanceOf(Date);
      expect(encontrada).toEqual(cita);
    });
  });

  test('guarda NULL cuando se omite motivo', async () => {
    await enTransaccion(async (client) => {
      const cita = await crear(client, datosCita(await datosBase(client, 10)));

      expect(cita.motivo).toBeNull();
    });
  });

  test('buscarPorId devuelve null cuando la cita no existe', async () => {
    await enTransaccion(async (client) => {
      await expect(buscarPorId(client, '0')).resolves.toBeNull();
    });
  });

  test('cancelar actualiza la cita sin borrar la fila', async () => {
    await enTransaccion(async (client) => {
      const datos = datosCita(await datosBase(client, 80));
      const cita = await crear(client, datos);
      const motivo = 'La persona solicitó cancelar';

      const cancelada = await cancelar(client, {
        id: cita.id,
        cancelada_por_id: datos.creada_por_id,
        motivo_cancelacion: motivo,
      });
      const encontrada = await buscarPorId(client, cita.id);

      expect(cancelada).toMatchObject({
        id: cita.id,
        estado: 'cancelada',
        cancelada_por_id: datos.creada_por_id,
        motivo_cancelacion: motivo,
      });
      expect(cancelada.cancelada_en).toBeInstanceOf(Date);
      expect(encontrada).toEqual(cancelada);
    });
  });

  test('cancelar devuelve null cuando la cita no existe', async () => {
    await enTransaccion(async (client) => {
      await expect(cancelar(client, {
        id: '0',
        cancelada_por_id: '1',
        motivo_cancelacion: 'No existe',
      })).resolves.toBeNull();
    });
  });

  test('cancelar devuelve null si ya estaba cancelada y conserva el motivo original', async () => {
    await enTransaccion(async (client) => {
      const datos = datosCita(await datosBase(client, 90));
      const cita = await crear(client, datos);
      const motivoOriginal = 'Motivo original';

      await cancelar(client, {
        id: cita.id,
        cancelada_por_id: datos.creada_por_id,
        motivo_cancelacion: motivoOriginal,
      });
      await expect(cancelar(client, {
        id: cita.id,
        cancelada_por_id: datos.creada_por_id,
        motivo_cancelacion: 'Otro motivo',
      })).resolves.toBeNull();

      const encontrada = await buscarPorId(client, cita.id);
      expect(encontrada.motivo_cancelacion).toBe(motivoOriginal);
    });
  });

  test('cancelar libera el horario y conserva la cita cancelada', async () => {
    await enTransaccion(async (client) => {
      const datos = datosCita(await datosBase(client, 100));
      const cita = await crear(client, datos);

      await cancelar(client, {
        id: cita.id,
        cancelada_por_id: datos.creada_por_id,
        motivo_cancelacion: 'Se libera la franja',
      });
      const nueva = await crear(client, datos);

      expect(String(nueva.id)).not.toBe(String(cita.id));
      expect(nueva.estado).toBe('activa');
      await expect(buscarPorId(client, cita.id)).resolves.toMatchObject({
        estado: 'cancelada',
      });
    });
  });

  test('convierte el cruce exacto en ConflictoDeHorario', async () => {
    await enTransaccion(async (client) => {
      const datos = datosCita(await datosBase(client, 20));
      await crear(client, datos);

      // Tras un error de PostgreSQL, la transacción queda abortada; esta prueba termina aquí.
      const error = await crear(client, datos).catch((rechazo) => rechazo);
      expect(error).toBeInstanceOf(ConflictoDeHorario);
      expect(error.codigo).toBe('CONFLICTO_HORARIO');
      expect(error.message).toBe('El profesional ya tiene una cita en ese horario. Elige otro horario.');
      expect(error.cause).toMatchObject({ code: '23P01' });
    });
  });

  test('convierte un cruce parcial en ConflictoDeHorario', async () => {
    await enTransaccion(async (client) => {
      const datos = datosCita(await datosBase(client, 30));
      await crear(client, datos);

      const error = await crear(client, datosCita(datos, {
        inicio: '2026-12-07T10:30:00-05:00',
        fin: '2026-12-07T11:30:00-05:00',
      })).catch((rechazo) => rechazo);
      expect(error).toBeInstanceOf(ConflictoDeHorario);
      expect(error.codigo).toBe('CONFLICTO_HORARIO');
      expect(error.cause).toMatchObject({ code: '23P01' });
    });
  });

  test('acepta citas pegadas para el mismo profesional', async () => {
    await enTransaccion(async (client) => {
      const datos = datosCita(await datosBase(client, 40));
      const primera = await crear(client, datos);
      const segunda = await crear(client, datosCita(datos, {
        inicio: '2026-12-07T11:00:00-05:00',
        fin: '2026-12-07T12:00:00-05:00',
      }));

      expect(primera.estado).toBe('activa');
      expect(segunda.estado).toBe('activa');
    });
  });

  test('una cita cancelada no bloquea de nuevo el horario', async () => {
    await enTransaccion(async (client) => {
      const datos = datosCita(await datosBase(client, 50));
      const cita = await crear(client, datos);
      await client.query(
        `UPDATE citas
         SET estado = 'cancelada',
             cancelada_por_id = $1,
             cancelada_en = $2,
             motivo_cancelacion = $3
         WHERE id = $4`,
        [
          datos.creada_por_id,
          '2026-12-06T09:00:00-05:00',
          'Solicitud de prueba',
          cita.id,
        ]
      );

      const nueva = await crear(client, datos);
      expect(nueva.estado).toBe('activa');
    });
  });

  test('no transforma otros errores de PostgreSQL', async () => {
    await enTransaccion(async (client) => {
      const datos = datosCita(await datosBase(client, 60), { paciente_id: '0' });

      // El error esperado aborta la transacción; no se consulta de nuevo antes del ROLLBACK.
      const error = await crear(client, datos).catch((rechazo) => rechazo);
      expect(error).not.toBeInstanceOf(ConflictoDeHorario);
      expect(error).toMatchObject({ code: '23503' });
    });
  });

  test('guarda el motivo como texto literal y la tabla sigue disponible', async () => {
    await enTransaccion(async (client) => {
      const motivo = "'; DROP TABLE citas; --";
      const cita = await crear(client, datosCita(await datosBase(client, 70), { motivo }));
      const encontrada = await buscarPorId(client, cita.id);

      expect(encontrada.motivo).toBe(motivo);
      expect(encontrada.id).toBe(cita.id);
    });
  });
});
