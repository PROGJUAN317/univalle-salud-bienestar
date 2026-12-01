const { AppError } = require('../../src/middlewares/errors');
const { crearServicioAuth } = require('../../src/services/auth');

const datosRegistro = {
  tipo_documento: 'CC',
  numero_documento: 'A12345',
  nombre_completo: 'Ana Prueba',
  fecha_nacimiento: '1995-06-15',
  correo: 'ana.prueba@correounivalle.edu.co',
  vinculo: 'estudiante',
  contrasena: 'claveSegura1',
};

function crearDependencias({ existe = false, crear = jest.fn() } = {}) {
  const usuarios = {
    existePorDocumentoOCorreo: jest.fn().mockResolvedValue(existe),
    crear,
  };
  const bcryptjs = { hash: jest.fn().mockResolvedValue('hash-bcrypt-prueba') };
  const auth = crearServicioAuth({ usuarios, bcryptjs });

  return { auth, usuarios, bcryptjs };
}

describe('servicio de autenticación: registro', () => {
  test('guarda un hash y fuerza los valores del rol paciente', async () => {
    const { auth, usuarios, bcryptjs } = crearDependencias();

    await auth.registrar({
      ...datosRegistro,
      rol: 'administrador',
      telefono: '3001234567',
    });

    expect(usuarios.existePorDocumentoOCorreo).toHaveBeenCalledWith({
      tipo_documento: datosRegistro.tipo_documento,
      numero_documento: datosRegistro.numero_documento,
      correo: datosRegistro.correo,
    });
    expect(bcryptjs.hash).toHaveBeenCalledWith(datosRegistro.contrasena, 12);
    expect(usuarios.crear).toHaveBeenCalledWith({
      tipo_documento: datosRegistro.tipo_documento,
      numero_documento: datosRegistro.numero_documento,
      nombre_completo: datosRegistro.nombre_completo,
      fecha_nacimiento: datosRegistro.fecha_nacimiento,
      correo: datosRegistro.correo,
      contrasena_hash: 'hash-bcrypt-prueba',
      rol: 'paciente',
      vinculo: datosRegistro.vinculo,
      activo: true,
      debe_cambiar_contrasena: false,
    });
    expect(usuarios.crear.mock.calls[0][0]).not.toHaveProperty('contrasena');
    expect(usuarios.crear.mock.calls[0][0]).not.toHaveProperty('telefono');
  });

  test('rechaza un documento o correo existente sin hashear ni insertar', async () => {
    const { auth, usuarios, bcryptjs } = crearDependencias({ existe: true });

    await expect(auth.registrar(datosRegistro)).rejects.toMatchObject({
      status: 409,
      codigo: 'CUENTA_EXISTENTE',
      message:
        'Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión.',
    });
    expect(bcryptjs.hash).not.toHaveBeenCalled();
    expect(usuarios.crear).not.toHaveBeenCalled();
  });

  test('traduce una colisión 23505 del INSERT al mismo error 409', async () => {
    const errorBaseDatos = Object.assign(new Error('restricción única'), { code: '23505' });
    const { auth } = crearDependencias({ crear: jest.fn().mockRejectedValue(errorBaseDatos) });

    await expect(auth.registrar(datosRegistro)).rejects.toMatchObject({
      status: 409,
      codigo: 'CUENTA_EXISTENTE',
      message:
        'Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión.',
    });
  });

  test('propaga errores de base de datos distintos a una colisión única', async () => {
    const errorBaseDatos = Object.assign(new Error('conexión interrumpida'), { code: '08006' });
    const { auth } = crearDependencias({ crear: jest.fn().mockRejectedValue(errorBaseDatos) });

    await expect(auth.registrar(datosRegistro)).rejects.toBe(errorBaseDatos);
  });

  test('los errores de duplicado son errores de aplicación 409', async () => {
    const { auth } = crearDependencias({ existe: true });

    await expect(auth.registrar(datosRegistro)).rejects.toBeInstanceOf(AppError);
  });
});
