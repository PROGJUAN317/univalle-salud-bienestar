/* Pruebas de esquema de la tabla citas (migración 003).
   Cada prueba corre dentro de una transacción que termina en ROLLBACK,
   así no deja datos en la base. */
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

afterAll(async () => {
  await pool.end();
});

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
    [`9980000${n}`, `citas${n}@correounivalle.edu.co`, rol]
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

async function insertarCita(client, valores = {}) {
  const cita = {
    paciente_id: valores.paciente_id,
    profesional_id: valores.profesional_id,
    inicio: '2026-12-07T10:00:00-05:00',
    fin: '2026-12-07T11:00:00-05:00',
    origen: 'autogestion',
    ...valores,
    creada_por_id: valores.creada_por_id === undefined ? valores.paciente_id : valores.creada_por_id,
  };

  const columnas = Object.keys(cita);
  const parametros = columnas.map((columna) => cita[columna]);
  const placeholders = parametros.map((_, indice) => `$${indice + 1}`);
  const res = await client.query(
    `INSERT INTO citas (${columnas.join(', ')})
     VALUES (${placeholders.join(', ')})
     RETURNING id, estado`,
    parametros
  );
  return res.rows[0];
}

async function datosBase(client, n = 1) {
  return {
    paciente_id: await crearPaciente(client, n),
    profesional_id: await crearProfesional(client, n + 1),
  };
}

describe('esquema de citas', () => {
  test('acepta una cita de una hora con fin posterior al inicio', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, datos)).resolves.toBeDefined();
    });
  });

  describe('exclusión de citas', () => {
    test('rechaza la misma hora para el mismo profesional (exclusion_violation)', async () => {
      await enTransaccion(async (client) => {
        const datos = await datosBase(client);
        await insertarCita(client, datos);
        await expect(insertarCita(client, datos)).rejects.toMatchObject({ code: '23P01' });
      });
    });

    test('rechaza un solape parcial para el mismo profesional (exclusion_violation)', async () => {
      await enTransaccion(async (client) => {
        const datos = await datosBase(client);
        await insertarCita(client, datos);
        await expect(insertarCita(client, {
          ...datos,
          inicio: '2026-12-07T10:30:00-05:00',
          fin: '2026-12-07T11:30:00-05:00',
        })).rejects.toMatchObject({ code: '23P01' });
      });
    });

    test('acepta citas pegadas para el mismo profesional', async () => {
      await enTransaccion(async (client) => {
        const datos = await datosBase(client);
        await insertarCita(client, datos);
        await expect(insertarCita(client, {
          ...datos,
          inicio: '2026-12-07T11:00:00-05:00',
          fin: '2026-12-07T12:00:00-05:00',
        })).resolves.toBeDefined();
      });
    });

    test('una cita cancelada no bloquea el mismo horario', async () => {
      await enTransaccion(async (client) => {
        const datos = await datosBase(client);
        const canceladorId = await crearPaciente(client, 3);
        await insertarCita(client, {
          ...datos,
          estado: 'cancelada',
          cancelada_por_id: canceladorId,
          cancelada_en: '2026-12-06T09:00:00-05:00',
          motivo_cancelacion: 'Solicitud del paciente',
        });
        await expect(insertarCita(client, datos)).resolves.toBeDefined();
      });
    });

    test('acepta la misma hora para profesionales distintos', async () => {
      await enTransaccion(async (client) => {
        const datos = await datosBase(client);
        const otroProfesionalId = await crearProfesional(client, 3);
        await insertarCita(client, datos);
        await expect(insertarCita(client, {
          ...datos,
          profesional_id: otroProfesionalId,
        })).resolves.toBeDefined();
      });
    });
  });

  test('rechaza un fin anterior al inicio (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, {
        ...datos,
        inicio: '2026-12-07T10:00:00-05:00',
        fin: '2026-12-07T09:00:00-05:00',
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('rechaza un fin igual al inicio (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, {
        ...datos,
        inicio: '2026-12-07T10:00:00-05:00',
        fin: '2026-12-07T10:00:00-05:00',
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('rechaza una duración de dos horas (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, {
        ...datos,
        fin: '2026-12-07T12:00:00-05:00',
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('rechaza una duración de 59 minutos (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, {
        ...datos,
        fin: '2026-12-07T10:59:00-05:00',
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('acepta una cita cancelada con los tres campos de cancelación', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      const canceladorId = await crearPaciente(client, 3);
      await expect(insertarCita(client, {
        ...datos,
        estado: 'cancelada',
        cancelada_por_id: canceladorId,
        cancelada_en: '2026-12-06T09:00:00-05:00',
        motivo_cancelacion: 'Solicitud del paciente',
      })).resolves.toBeDefined();
    });
  });

  test.each([
    ['cancelada_por_id', 'canceladorId'],
    ['cancelada_en', null],
    ['motivo_cancelacion', null],
  ])('rechaza una cita cancelada sin %s (check_violation)', async (campo, valor) => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      const canceladorId = await crearPaciente(client, 3);
      const cancelacion = {
        estado: 'cancelada',
        cancelada_por_id: canceladorId,
        cancelada_en: '2026-12-06T09:00:00-05:00',
        motivo_cancelacion: 'Solicitud del paciente',
      };
      if (campo === 'cancelada_por_id') {
        cancelacion[campo] = null;
      } else {
        cancelacion[campo] = valor;
      }

      await expect(insertarCita(client, {
        ...datos,
        ...cancelacion,
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('rechaza campos de cancelación en una cita activa (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      const canceladorId = await crearPaciente(client, 3);
      await expect(insertarCita(client, {
        ...datos,
        estado: 'activa',
        cancelada_por_id: canceladorId,
        cancelada_en: '2026-12-06T09:00:00-05:00',
        motivo_cancelacion: 'Solicitud del paciente',
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('acepta autogestión creada por el paciente', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, datos)).resolves.toBeDefined();
    });
  });

  test('rechaza autogestión creada por otro usuario (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      const otroUsuarioId = await crearPaciente(client, 3);
      await expect(insertarCita(client, {
        ...datos,
        creada_por_id: otroUsuarioId,
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('acepta origen administrativo con otro creador', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      const otroUsuarioId = await crearPaciente(client, 3);
      await expect(insertarCita(client, {
        ...datos,
        origen: 'administrativa',
        creada_por_id: otroUsuarioId,
      })).resolves.toBeDefined();
    });
  });

  test('rechaza un estado inválido (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, {
        ...datos,
        estado: 'pendiente',
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('rechaza un origen inválido (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, {
        ...datos,
        origen: 'telefono',
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('estado queda en activa por defecto', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      const cita = await insertarCita(client, datos);
      expect(cita.estado).toBe('activa');
    });
  });

  test('rechaza un paciente inexistente (foreign_key_violation)', async () => {
    await enTransaccion(async (client) => {
      const profesionalId = await crearProfesional(client, 2);
      await expect(insertarCita(client, {
        paciente_id: 0,
        profesional_id: profesionalId,
      })).rejects.toMatchObject({ code: '23503' });
    });
  });

  test('rechaza un profesional inexistente (foreign_key_violation)', async () => {
    await enTransaccion(async (client) => {
      const pacienteId = await crearPaciente(client, 1);
      await expect(insertarCita(client, {
        paciente_id: pacienteId,
        profesional_id: 0,
      })).rejects.toMatchObject({ code: '23503' });
    });
  });

  test('rechaza un motivo de más de 500 caracteres (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, {
        ...datos,
        motivo: 'a'.repeat(501),
      })).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('acepta un motivo de exactamente 500 caracteres', async () => {
    await enTransaccion(async (client) => {
      const datos = await datosBase(client);
      await expect(insertarCita(client, {
        ...datos,
        motivo: 'a'.repeat(500),
      })).resolves.toBeDefined();
    });
  });
});
