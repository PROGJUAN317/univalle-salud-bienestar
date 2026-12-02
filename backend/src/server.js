const { env, assertEnv } = require('./config/env');
const logger = require('./config/logger');
const { getPool } = require('./config/db');
const { createApp } = require('./app');
const { crearRepositorioUsuarios } = require('./repositories/usuarios');

assertEnv();
const db = getPool();
const usuariosRepository = crearRepositorioUsuarios(db);
const app = createApp({ db, usuariosRepository, config: env, logger });
app.listen(env.port, () => logger.info({ port: env.port }, 'Servidor iniciado'));
