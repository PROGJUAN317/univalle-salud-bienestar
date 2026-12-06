/* Pruebas de esquema de la tabla profesionales (migración 002).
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

// Usuario de ejemplo que cumple las restricciones de 001_usuarios.sql.
async function crearUsuario(client, n) {
  const res = await client.query(
    `INSERT INTO usuarios
       (tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
        correo, contrasena_hash, rol, vinculo)
     VALUES ('CC', $1, 'Profesional de prueba', '1990-01-01',
             $2, 'hash-de-prueba', 'profesional', 'trabajador')
     RETURNING id`,
    [`9990000${n}`, `profesional${n}@correounivalle.edu.co`]
  );
  return res.rows[0].id;
}

const INSERTAR = 'INSERT INTO profesionales (usuario_id, especialidad) VALUES ($1, $2)';

describe('esquema de profesionales', () => {
  test('acepta las dos especialidades válidas', async () => {
    await enTransaccion(async (client) => {
      const u1 = await crearUsuario(client, 1);
      const u2 = await crearUsuario(client, 2);
      await expect(client.query(INSERTAR, [u1, 'psicologia'])).resolves.toBeDefined();
      await expect(client.query(INSERTAR, [u2, 'odontologia'])).resolves.toBeDefined();
    });
  });

  test('rechaza una especialidad inválida (check_violation)', async () => {
    await enTransaccion(async (client) => {
      const u1 = await crearUsuario(client, 1);
      await expect(client.query(INSERTAR, [u1, 'medicina'])).rejects.toMatchObject({ code: '23514' });
    });
  });

  test('rechaza el mismo usuario como profesional dos veces (unique_violation)', async () => {
    await enTransaccion(async (client) => {
      const u1 = await crearUsuario(client, 1);
      await client.query(INSERTAR, [u1, 'psicologia']);
      await expect(client.query(INSERTAR, [u1, 'odontologia'])).rejects.toMatchObject({ code: '23505' });
    });
  });

  test('rechaza un usuario que no existe (foreign_key_violation)', async () => {
    await enTransaccion(async (client) => {
      await expect(client.query(INSERTAR, [0, 'psicologia'])).rejects.toMatchObject({ code: '23503' });
    });
  });

  test('activo queda en true y creado_en se llena por defecto', async () => {
    await enTransaccion(async (client) => {
      const u1 = await crearUsuario(client, 1);
      const res = await client.query(`${INSERTAR} RETURNING activo, creado_en`, [u1, 'psicologia']);
      expect(res.rows[0].activo).toBe(true);
      expect(res.rows[0].creado_en).toBeInstanceOf(Date);
    });
  });

  test('no permite borrar un usuario que es profesional (sin borrado en cascada)', async () => {
    await enTransaccion(async (client) => {
      const u1 = await crearUsuario(client, 1);
      await client.query(INSERTAR, [u1, 'psicologia']);
      await expect(client.query('DELETE FROM usuarios WHERE id = $1', [u1])).rejects.toMatchObject({ code: '23503' });
    });
  });
});