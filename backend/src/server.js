const { env, assertEnv } = require('./config/env');
const logger = require('./config/logger');
const { getPool } = require('./config/db');
const { createApp } = require('./app');

assertEnv();
const app = createApp({ db: getPool(), config: env, logger });
app.listen(env.port, () => logger.info({ port: env.port }, 'Servidor iniciado'));
