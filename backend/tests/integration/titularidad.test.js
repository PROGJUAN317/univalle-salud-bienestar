const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { autenticar } = require('../../src/middlewares/autenticar');
const { autorizar } = require('../../src/middlewares/autorizar');
const { notFound } = require('../../src/middlewares/errors');
const { puedeSobre } = require('../../src/services/permisos');

const SECRETO_PRUEBA = 'secreto-de-prueba-para-titularidad-de-citas';
const usuarios = new Map([
  ['11', { id: '11', rol: 'paciente', activo: true, debe_cambiar_contrasena: false }],
  ['22', { id: '22', rol: 'profesional', activo: true, debe_cambiar_contrasena: false }],
]);
const citas = {
  propia: { paciente_id: '11', profesional_usuario_id: '22' },
  asignada: { paciente_id: '33', profesional_usuario_id: '22' },
  ajena: { paciente_id: '33', profesional_usuario_id: '44' },
};

function tokenPara(id) {
  return jwt.sign({ sub: id }, SECRETO_PRUEBA, { algorithm: 'HS256' });
}

const usuariosRepository = {
  buscarUsuarioAutenticadoPorId: jest.fn(async (id) => usuarios.get(id) || null),
};
const autenticacion = autenticar({
  usuariosRepository,
  config: { jwtSecret: SECRETO_PRUEBA },
});
const app = express();

app.get(
  '/citas/:id',
  autenticacion,
  autorizar('citas:consultar'),
  (req, res) => {
    const cita = citas[req.params.id];
    if (!cita || !puedeSobre(req.usuario, 'citas:consultar', cita)) {
      return notFound(req, res);
    }
    return res.status(200).json({ id: req.params.id });
  }
);

describe('interacción entre autenticar, autorizar y puedeSobre', () => {
  test('permite al titular consultar su cita', async () => {
    const respuesta = await request(app)
      .get('/citas/propia')
      .set('Authorization', `Bearer ${tokenPara('11')}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ id: 'propia' });
  });

  test('permite al profesional asignado consultar la cita', async () => {
    const respuesta = await request(app)
      .get('/citas/asignada')
      .set('Authorization', `Bearer ${tokenPara('22')}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ id: 'asignada' });
  });

  test('responde 404 al paciente ante una cita ajena', async () => {
    const respuesta = await request(app)
      .get('/citas/ajena')
      .set('Authorization', `Bearer ${tokenPara('11')}`);

    expect(respuesta.status).toBe(404);
    expect(respuesta.body.error.codigo).toBe('RUTA_NO_ENCONTRADA');
  });

  test('responde 401 si falta el token', async () => {
    const respuesta = await request(app).get('/citas/propia');

    expect(respuesta.status).toBe(401);
    expect(respuesta.body.error.codigo).toBe('SESION_NO_VALIDA');
  });
});
