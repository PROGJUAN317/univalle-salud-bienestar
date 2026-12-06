const path = require('path');
const { Pool } = require('pg');
const { ZodError } = require('zod');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const { AppError } = require('../src/middlewares/errors');
const { crearPrimerAdmin } = require('../src/services/auth');

const VARIABLES_PRIMER_ADMIN = [
  ['tipo_documento', 'PRIMER_ADMIN_TIPO_DOCUMENTO'],
  ['numero_documento', 'PRIMER_ADMIN_NUMERO_DOCUMENTO'],
  ['nombre_completo', 'PRIMER_ADMIN_NOMBRE_COMPLETO'],
  ['correo', 'PRIMER_ADMIN_CORREO'],
  ['fecha_nacimiento', 'PRIMER_ADMIN_FECHA_NACIMIENTO'],
  ['contrasena', 'PRIMER_ADMIN_CONTRASENA'],
];

function leerDatosPrimerAdmin() {
  const faltantes = VARIABLES_PRIMER_ADMIN
    .map(([, variable]) => variable)
    .filter((variable) => !process.env[variable]);

  if (faltantes.length > 0) {
    throw new AppError(
      `Faltan variables de entorno: ${faltantes.join(', ')}.`,
      400,
      'CONFIGURACION_INCOMPLETA'
    );
  }

  return Object.fromEntries(
    VARIABLES_PRIMER_ADMIN.map(([campo, variable]) => [campo, process.env[variable]])
  );
}

function obtenerMensajeSeguro(error) {
  if (error instanceof ZodError) {
    return error.issues.map((incidencia) => incidencia.message).join(' ');
  }
  if (error instanceof AppError) return error.message;
  return 'No fue posible crear el administrador. Verifica la configuración y la base de datos.';
}

async function main() {
  const datos = leerDatosPrimerAdmin();
  if (!process.env.DATABASE_URL) {
    throw new AppError(
      'Falta DATABASE_URL para conectar con la base de datos.',
      400,
      'CONFIGURACION_INCOMPLETA'
    );
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let cliente;
  let transaccionIniciada = false;

  try {
    cliente = await pool.connect();
    await cliente.query('BEGIN');
    transaccionIniciada = true;
    await crearPrimerAdmin(cliente, datos);
    await cliente.query('COMMIT');
    transaccionIniciada = false;
  } catch (error) {
    if (cliente && transaccionIniciada) await cliente.query('ROLLBACK');
    throw error;
  } finally {
    if (cliente) cliente.release();
    await pool.end();
  }
}

main()
  .then(() => process.stdout.write('Administrador creado\n'))
  .catch((error) => {
    process.stderr.write(`${obtenerMensajeSeguro(error)}\n`);
    process.exitCode = 1;
  });
