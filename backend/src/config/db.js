const { Pool } = require('pg');
const { env } = require('./env');

let pool;

// El pool se crea la primera vez que se necesita.
function getPool() {
  if (!pool) {
    pool = new Pool({ connectionString: env.databaseUrl });
  }
  return pool;
}

module.exports = { getPool };
