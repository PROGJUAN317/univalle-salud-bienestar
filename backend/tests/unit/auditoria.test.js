const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { registrar } = require('../../src/repositories/auditoria');

const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-de-prueba' };
const evento = { actor_id: '1', titular_id: '2', accion: 'usuario.cambiar_rol', entidad_id: '2', origen: 'administrativa' };

describe('registrar: lista cerrada', () => {
  test.each([
    'correo', 'telefono', 'numero_documento', 'fecha_nacimiento', 'motivo', 'contrasena', 'contrasena_hash', 'token', 'cuerpo',
  ])('rechaza el campo %s sin escribir ni repetir su valor', async (campo) => {
    const cliente = { query: jest.fn() };
    const intento = registrar(cliente, { ...evento, [campo]: 'dato-sensible' });
    await expect(intento).rejects.toThrow(`Campo no permitido en la bitácora: ${campo}`);
    await expect(intento).rejects.not.toThrow('dato-sensible');
    expect(cliente.query).not.toHaveBeenCalled();
  });

  test('rechaza una acción que no está en la lista', async () => {
    const cliente = { query: jest.fn() };
    await expect(registrar(cliente, { ...evento, accion: 'usuario.espiar' })).rejects.toThrow('Acción no permitida');
    expect(cliente.query).not.toHaveBeenCalled();
  });
});

function preparar({ rol = 'administrador', debeCambiar = false } = {}) {
  const servicioAuditoria = {
    listar: jest.fn().mockResolvedValue({ registros: [], pagina: 1, limite: 50, total: 0 }),
  };
  const servicioMetricas = { obtener: jest.fn().mockResolvedValue({ usuarios: { activos: 3 } }) };
  const app = createApp({
    db: { query: jest.fn() },
    config,
    logger: { info: jest.fn(), error: jest.fn() },
    servicioAuditoria,
    servicioMetricas,
    usuariosRepository: {
      buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({
        id: '42', rol, activo: true, debe_cambiar_contrasena: debeCambiar,
      }),
    },
  });
  const token = jwt.sign({ sub: '42' }, config.jwtSecret);
  const pedir = (ruta) => request(app).get(ruta).set('Authorization', `Bearer ${token}`);
  const llamadas = () => [...servicioAuditoria.listar.mock.calls, ...servicioMetricas.obtener.mock.calls];
  return { app, pedir, llamadas, servicioAuditoria };
}

describe.each(['/api/auditoria', '/api/metricas'])('GET %s: acceso', (ruta) => {
  test('el administrador recibe 200 sin caché', async () => {
    const respuesta = await preparar().pedir(ruta);
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
  });

  test.each(['paciente', 'profesional'])('%s recibe 403 y no llega al servicio', async (rol) => {
    const { pedir, llamadas } = preparar({ rol });
    const respuesta = await pedir(ruta);
    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
    expect(llamadas()).toEqual([]);
  });

  test('sin token responde 401 y con contraseña temporal 403', async () => {
    expect((await request(preparar().app).get(ruta)).status).toBe(401);
    const { pedir, llamadas } = preparar({ debeCambiar: true });
    expect((await pedir(ruta)).body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
    expect(llamadas()).toEqual([]);
  });
});

describe('GET /api/auditoria: filtros', () => {
  test('usa valores por defecto y acepta el límite máximo', async () => {
    const { pedir, servicioAuditoria } = preparar();
    await pedir('/api/auditoria');
    expect(servicioAuditoria.listar).toHaveBeenLastCalledWith({ pagina: 1, limite: 50 });
    await pedir('/api/auditoria?pagina=2&limite=100&accion=usuario.crear&desde=2026-12-01&hasta=2026-12-01');
    expect(servicioAuditoria.listar).toHaveBeenLastCalledWith({
      pagina: 2, limite: 100, accion: 'usuario.crear', desde: '2026-12-01', hasta: '2026-12-01',
    });
  });

  test.each([
    'limite=101', 'limite=0', 'pagina=0', 'pagina=1.5', 'pagina=99999999999999', 'accion=usuario.espiar',
    'desde=2026-02-30', 'hasta=ayer', 'desde=2026-12-02&hasta=2026-12-01',
  ])('rechaza con 400: %s', async (consulta) => {
    const { pedir, llamadas } = preparar();
    const respuesta = await pedir(`/api/auditoria?${consulta}`);
    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.codigo).toBe('DATOS_INVALIDOS');
    expect(llamadas()).toEqual([]);
  });
});
