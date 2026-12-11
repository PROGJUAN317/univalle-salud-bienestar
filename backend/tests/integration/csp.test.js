const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { createApp } = require('../../src/app');

describe('Content-Security-Policy', () => {
  let frontendDir;
  let app;

  beforeAll(() => {
    frontendDir = fs.mkdtempSync(path.join(os.tmpdir(), 'univalle-csp-'));
    fs.writeFileSync(
      path.join(frontendDir, 'index.html'),
      '<!doctype html><html><body><main>Frontend de prueba</main></body></html>'
    );
    app = createApp({
      db: { query: jest.fn().mockResolvedValue({ rows: [] }) },
      config: { nodeEnv: 'test', trustProxyHops: 0 },
      logger: { info: jest.fn(), error: jest.fn() },
      frontendDistPath: frontendDir,
    });
  });

  afterAll(() => {
    if (frontendDir) {
      fs.rmSync(frontendDir, { recursive: true, force: true });
    }
  });

  function obtenerDirectiva(politica, nombre) {
    const directiva = politica
      .split(';')
      .map((parte) => parte.trim())
      .find((parte) => parte.startsWith(`${nombre} `));
    expect(directiva).toBeDefined();
    return directiva.split(/\s+/).slice(1);
  }

  test('sirve el frontend y mantiene las directivas CSP esperadas en la respuesta', async () => {
    const respuesta = await request(app).get('/');
    const politica = respuesta.headers['content-security-policy'];

    expect(respuesta.status).toBe(200);
    expect(respuesta.text).toContain('Frontend de prueba');
    expect(politica).toBeDefined();

    const scriptSrc = obtenerDirectiva(politica, 'script-src');
    const scriptSrcAttr = obtenerDirectiva(politica, 'script-src-attr');
    const imgSrc = obtenerDirectiva(politica, 'img-src');
    const styleSrc = obtenerDirectiva(politica, 'style-src');
    const fontSrc = obtenerDirectiva(politica, 'font-src');

    expect(scriptSrc).toEqual(["'self'"]);
    expect(scriptSrcAttr).toEqual(["'none'"]);
    expect(politica).not.toContain("'unsafe-eval'");
    expect(imgSrc).toEqual(["'self'", 'data:']);

    // Pendiente: endurecer style-src y font-src cuando se retiren los recursos externos.
    expect(styleSrc).toEqual(
      expect.arrayContaining([
        "'unsafe-inline'",
        'https://cdnjs.cloudflare.com',
        'https://fonts.googleapis.com',
      ])
    );
    expect(fontSrc).toContain('https://fonts.gstatic.com');
  });

  test('una ruta API inexistente conserva la respuesta JSON 404', async () => {
    const respuesta = await request(app).get('/api/no-existe');

    expect(respuesta.status).toBe(404);
    expect(respuesta.body).toEqual({
      error: {
        codigo: 'RUTA_NO_ENCONTRADA',
        mensaje: 'La ruta solicitada no existe.',
      },
    });
  });
});
