const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');

const config = { nodeEnv: 'test', trustProxyHops: 0, jwtSecret: 'secreto-de-prueba' };
const encontrado = { id: '7', nombre_completo: 'Ana Prueba', tipo_documento: 'CC', numero_documento: '900123' };
const modificado = { id: '7', nombre_completo: 'Ana Prueba', rol: 'paciente', activo: true };

function preparar({ rol = 'administrador', debeCambiar = false } = {}) {
  const servicio = {
    buscarPorDocumento: jest.fn().mockResolvedValue([encontrado]),
    cambiarRol: jest.fn().mockResolvedValue(modificado),
    cambiarEstado: jest.fn().mockResolvedValue(modificado),
  };
  const logger = { info: jest.fn(), error: jest.fn() };
  const app = createApp({
    db: { query: jest.fn() },
    config,
    logger,
    servicioUsuarios: servicio,
    usuariosRepository: {
      buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({
        id: '42', rol, activo: true, debe_cambiar_contrasena: debeCambiar,
      }),
    },
  });
  const token = jwt.sign({ sub: '42' }, config.jwtSecret, { algorithm: 'HS256' });
  const pedir = (metodo, ruta, cuerpo) =>
    request(app)[metodo](ruta).set('Authorization', `Bearer ${token}`).send(cuerpo);
  const llamadas = () => Object.values(servicio).flatMap((funcion) => funcion.mock.calls);
  return { app, logger, servicio, pedir, llamadas };
}

describe.each([
  ['get', '/api/usuarios?documento=900123', undefined],
  ['patch', '/api/usuarios/7/rol', { rol: 'paciente' }],
  ['patch', '/api/usuarios/7/estado', { activo: true }],
])('%s %s: acceso', (metodo, ruta, cuerpo) => {
  test('el administrador recibe 200 sin caché', async () => {
    const respuesta = await preparar().pedir(metodo, ruta, cuerpo);
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('no-store');
  });

  test.each(['paciente', 'profesional'])('%s recibe 403 y no llega al servicio', async (rol) => {
    const { pedir, llamadas } = preparar({ rol });
    const respuesta = await pedir(metodo, ruta, cuerpo);
    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
    expect(llamadas()).toEqual([]);
  });

  test('sin token responde 401 y con contraseña temporal 403', async () => {
    expect((await request(preparar().app)[metodo](ruta).send(cuerpo)).status).toBe(401);

    const { pedir, llamadas } = preparar({ debeCambiar: true });
    const respuesta = await pedir(metodo, ruta, cuerpo);
    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
    expect(llamadas()).toEqual([]);
  });
});

describe('validación de la entrada', () => {
  test.each([
    ['get', '/api/usuarios', undefined],
    ['get', '/api/usuarios?documento=', undefined],
    ['get', '/api/usuarios?documento=123', undefined],
    ['get', `/api/usuarios?documento=${'1'.repeat(21)}`, undefined],
    ['get', '/api/usuarios?documento=1234%25', undefined],
    ['get', '/api/usuarios?documento=1234&documento=5678', undefined],
    ['patch', '/api/usuarios/0/rol', { rol: 'paciente' }],
    ['patch', `/api/usuarios/${'9'.repeat(19)}/rol`, { rol: 'paciente' }],
    ['patch', '/api/usuarios/7/rol', { rol: 'superusuario' }],
    ['patch', '/api/usuarios/7/rol', undefined],
    ['patch', '/api/usuarios/abc/estado', { activo: true }],
    ['patch', '/api/usuarios/7/estado', { activo: 'false' }],
    ['patch', '/api/usuarios/7/estado', {}],
  ])('rechaza con 400: %s %s %j', async (metodo, ruta, cuerpo) => {
    const { pedir, llamadas } = preparar();
    const respuesta = await pedir(metodo, ruta, cuerpo);
    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.codigo).toBe('DATOS_INVALIDOS');
    expect(llamadas()).toEqual([]);
  });

  test.each(['1234', 'A'.repeat(20)])('límite: acepta el documento %s', async (documento) => {
    const { pedir, servicio } = preparar();
    expect((await pedir('get', `/api/usuarios?documento=${documento}`)).status).toBe(200);
    expect(servicio.buscarPorDocumento).toHaveBeenCalledWith(documento);
  });

  test('cada ruta pasa al servicio solo su campo', async () => {
    const { pedir, servicio } = preparar();
    await pedir('patch', '/api/usuarios/7/rol', { rol: 'paciente', activo: false });
    await pedir('patch', '/api/usuarios/7/estado', { activo: false, rol: 'administrador' });
    expect(servicio.cambiarRol).toHaveBeenCalledWith('7', 'paciente', '42');
    expect(servicio.cambiarEstado).toHaveBeenCalledWith('7', false, '42');
  });
});

test('el documento buscado no queda en los registros, ni siquiera al fallar', async () => {
  const { pedir, servicio, logger } = preparar();
  await pedir('get', '/api/usuarios?documento=900123');
  servicio.buscarPorDocumento.mockRejectedValue(new Error('fallo'));
  expect((await pedir('get', '/api/usuarios?documento=900123')).status).toBe(500);

  const registros = JSON.stringify([...logger.info.mock.calls, ...logger.error.mock.calls]);
  expect(logger.error).toHaveBeenCalled();
  expect(registros).toContain('/api/usuarios');
  expect(registros).not.toContain('900123');
});
