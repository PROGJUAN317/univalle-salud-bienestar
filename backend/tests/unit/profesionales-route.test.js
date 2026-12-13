const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../../src/app');

const config = {
  nodeEnv: 'test',
  trustProxyHops: 0,
  jwtSecret: 'secreto-de-prueba',
};

const datosProfesional = {
  tipo_documento: 'CC',
  numero_documento: '1234AB',
  nombre_completo: 'Ana Prueba',
  correo: 'ana.prueba@correounivalle.edu.co',
  fecha_nacimiento: '1995-06-15',
  especialidad: 'psicologia',
};

function crearApp(servicioProfesionales) {
  const usuariosRepository = {
    buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue({
      id: '42',
      rol: 'administrador',
      activo: true,
      debe_cambiar_contrasena: false,
    }),
  };
  const logger = { info: jest.fn(), error: jest.fn() };
  const app = createApp({
    db: { query: jest.fn() },
    config,
    logger,
    usuariosRepository,
    servicioProfesionales,
  });
  const token = jwt.sign({ sub: '42' }, config.jwtSecret, { algorithm: 'HS256' });

  return { app, token };
}

describe('POST /api/profesionales', () => {
  test('responde 201 sin caché con el resultado del servicio y solo datos permitidos', async () => {
    const resultado = {
      profesional: {
        id: '8',
        usuario_id: '42',
        nombre_completo: 'Ana Prueba',
        especialidad: 'psicologia',
      },
      contrasena_temporal: 'Abcdef234567',
    };
    const servicioProfesionales = {
      crearProfesional: jest.fn().mockResolvedValue(resultado),
    };
    const { app, token } = crearApp(servicioProfesionales);

    const respuesta = await request(app)
      .post('/api/profesionales')
      .set('Authorization', `Bearer ${token}`)
      .send({
        ...datosProfesional,
        rol: 'administrador',
        vinculo: 'estudiante',
        contrasena: 'NoUsarEsta123',
        activo: false,
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.headers['cache-control']).toBe('no-store');
    expect(respuesta.body).toEqual(resultado);
    expect(respuesta.body).not.toHaveProperty('contrasena_hash');
    expect(servicioProfesionales.crearProfesional).toHaveBeenCalledWith(datosProfesional, '42');
  });

  test('rechaza una especialidad inválida antes de llamar al servicio', async () => {
    const servicioProfesionales = { crearProfesional: jest.fn() };
    const { app, token } = crearApp(servicioProfesionales);

    const respuesta = await request(app)
      .post('/api/profesionales')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...datosProfesional, especialidad: 'medicina' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.codigo).toBe('DATOS_INVALIDOS');
    expect(servicioProfesionales.crearProfesional).not.toHaveBeenCalled();
  });
});
