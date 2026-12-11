const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.resolve(__dirname, '../../scripts/migrate.js');

describe('npm run seed en producción', () => {
  test('se niega a cargar los datos de ejemplo con NODE_ENV=production, sin conectarse a la base', () => {
    const resultado = spawnSync(process.execPath, [SCRIPT, '--seed'], {
      env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: 'postgres://nadie@127.0.0.1:1/ninguna' },
      encoding: 'utf8',
      timeout: 20000,
    });

    expect(resultado.status).toBe(1);
    expect(resultado.stderr).toContain('Los datos de ejemplo no se cargan con NODE_ENV=production.');
  });
});
