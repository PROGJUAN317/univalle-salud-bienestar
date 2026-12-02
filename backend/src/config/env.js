const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  trustProxyHops:
    process.env.TRUST_PROXY_HOPS === undefined || process.env.TRUST_PROXY_HOPS === ''
      ? 0
      : Number(process.env.TRUST_PROXY_HOPS),
};

// Se valida al arrancar el servidor (no al importar), para no romper las pruebas.
function assertEnv() {
  const missing = [];
  if (!env.databaseUrl) missing.push('DATABASE_URL');
  if (!env.jwtSecret) missing.push('JWT_SECRET');
  if (missing.length) {
    throw new Error(`Faltan variables de entorno: ${missing.join(', ')}. Revisa .env.example`);
  }
  if (env.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres.');
  }
  if (!Number.isInteger(env.trustProxyHops) || env.trustProxyHops < 0) {
    throw new Error('TRUST_PROXY_HOPS debe ser un entero mayor o igual a 0.');
  }
}

module.exports = { env, assertEnv };
