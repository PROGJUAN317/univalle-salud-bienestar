const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');

const config = {
  nodeEnv: 'test',
  trustProxyHops: 0,
  jwtSecret: 'secreto-ficticio-para-rutas-de-citas',
};

function crearAppConRolNoPermitido(servicioCitas) {
  const usuariosRepository = {
    buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({
      id: '42',
      rol: 'invitado',
      activo: true,
      debe_cambiar_contrasena: false,
    }),
  };
  const app = createApp({
    db: { query: jest.fn() },
    config,
    logger: { info: jest.fn(), error: jest.fn() },
    usuariosRepository,
    servicioCitas,
  });
  const token = jwt.sign({ sub: '42' }, config.jwtSecret, { algorithm: 'HS256' });
  return { app, token };
}

function crearAppConCitaInexistente() {
  const db = { query: jest.fn().mockResolvedValue({ rows: [] }) };
  const usuariosRepository = {
    buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({
      id: '42',
      rol: 'paciente',
      activo: true,
      debe_cambiar_contrasena: false,
    }),
  };
  const app = createApp({
    db,
    config,
    logger: { info: jest.fn(), error: jest.fn() },
    usuariosRepository,
  });
  const token = jwt.sign({ sub: '42' }, config.jwtSecret, { algorithm: 'HS256' });
  return { app, token, db };
}

test('un rol sin permiso recibe 403 antes de llamar a reprogramar', async () => {
  const servicioCitas = { reprogramar: jest.fn() };
  const { app, token } = crearAppConRolNoPermitido(servicioCitas);

  const respuesta = await request(app)
    .patch('/api/citas/80/reprogramar')
    .set('Authorization', `Bearer ${token}`)
    .send({ inicio: '2026-12-12T19:00:00-05:00' });

  expect(respuesta.status).toBe(403);
  expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
  expect(servicioCitas.reprogramar).not.toHaveBeenCalled();
});

test('un rol sin permiso recibe 403 antes de llamar a cancelar', async () => {
  const servicioCitas = { cancelar: jest.fn() };
  const { app, token } = crearAppConRolNoPermitido(servicioCitas);

  const respuesta = await request(app)
    .post('/api/citas/80/cancelacion')
    .set('Authorization', `Bearer ${token}`)
    .send({ motivo: 'Solicitud de cancelación' });

  expect(respuesta.status).toBe(403);
  expect(respuesta.body.error.codigo).toBe('SIN_PERMISO');
  expect(servicioCitas.cancelar).not.toHaveBeenCalled();
});

test('cancelar una cita inexistente sigue respondiendo 404 antes de ejecutar la cancelación', async () => {
  const { app, token, db } = crearAppConCitaInexistente();

  const respuesta = await request(app)
    .post('/api/citas/80/cancelacion')
    .set('Authorization', `Bearer ${token}`)
    .send({ motivo: 'Solicitud de cancelación' });

  expect(respuesta.status).toBe(404);
  expect(respuesta.body.error.codigo).toBe('CITA_NO_ENCONTRADA');
  expect(db.query).toHaveBeenCalledTimes(1);
});
