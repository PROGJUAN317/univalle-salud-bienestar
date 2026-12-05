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

function crearDependencias({
  existe = false,
  crear = jest.fn(),
  usuario = null,
  hashPorId = { contrasena_hash: 'hash-guardado' },
  actualizarContrasena = jest.fn().mockResolvedValue({ id: '42' }),
} = {}) {
  const usuarios = {
    existePorDocumentoOCorreo: jest.fn().mockResolvedValue(existe),
    buscarPorDocumento: jest.fn().mockResolvedValue(usuario),
    buscarHashContrasenaPorId: jest.fn().mockResolvedValue(hashPorId),
    actualizarContrasena,
    crear,
  };
  const bcryptjs = {
    hash: jest.fn().mockResolvedValue('hash-bcrypt-prueba'),
    compare: jest.fn().mockResolvedValue(false),
  };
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

  describe('cambiarContrasena', () => {
    const cambio = {
      id: '42',
      contrasena_actual: 'claveActual1',
      contrasena_nueva: 'claveNueva2',
    };

    test('verifica la contraseña actual, guarda el hash nuevo y no devuelve datos', async () => {
      const { auth, usuarios, bcryptjs } = crearDependencias();
      bcryptjs.compare.mockResolvedValue(true);

      await expect(auth.cambiarContrasena(cambio)).resolves.toBeUndefined();

      expect(usuarios.buscarHashContrasenaPorId).toHaveBeenCalledWith('42');
      expect(bcryptjs.compare).toHaveBeenCalledTimes(1);
      expect(bcryptjs.compare).toHaveBeenCalledWith('claveActual1', 'hash-guardado');
      expect(bcryptjs.hash).toHaveBeenCalledWith('claveNueva2', 12);
      expect(usuarios.actualizarContrasena).toHaveBeenCalledWith({
        id: '42',
        contrasena_hash: 'hash-bcrypt-prueba',
      });
    });

    test('rechaza la contraseña actual incorrecta con 400 y no actualiza', async () => {
      const { auth, usuarios, bcryptjs } = crearDependencias();

      await expect(auth.cambiarContrasena(cambio)).rejects.toMatchObject({
        status: 400,
        codigo: 'CONTRASENA_ACTUAL_INCORRECTA',
        message: 'La contraseña actual no es correcta.',
      });
      expect(bcryptjs.hash).not.toHaveBeenCalled();
      expect(usuarios.actualizarContrasena).not.toHaveBeenCalled();
    });

    test('rechaza una contraseña nueva igual a la actual después de verificar la actual', async () => {
      const { auth, usuarios, bcryptjs } = crearDependencias();
      bcryptjs.compare.mockResolvedValue(true);

      await expect(
        auth.cambiarContrasena({
          ...cambio,
          contrasena_nueva: cambio.contrasena_actual,
        })
      ).rejects.toMatchObject({
        status: 400,
        codigo: 'CONTRASENA_NUEVA_IGUAL',
        message: 'La nueva contraseña debe ser distinta de la actual.',
      });
      expect(bcryptjs.compare).toHaveBeenCalledTimes(1);
      expect(bcryptjs.hash).not.toHaveBeenCalled();
      expect(usuarios.actualizarContrasena).not.toHaveBeenCalled();
    });

    test('si la contraseña actual es incorrecta, no revela si la nueva coincide', async () => {
      const { auth, usuarios, bcryptjs } = crearDependencias();

      await expect(
        auth.cambiarContrasena({
          ...cambio,
          contrasena_nueva: cambio.contrasena_actual,
        })
      ).rejects.toMatchObject({
        status: 400,
        codigo: 'CONTRASENA_ACTUAL_INCORRECTA',
      });
      expect(bcryptjs.compare).toHaveBeenCalledTimes(1);
      expect(bcryptjs.hash).not.toHaveBeenCalled();
      expect(usuarios.actualizarContrasena).not.toHaveBeenCalled();
    });

    test('devuelve 401 si la cuenta desapareció entre autenticación y actualización', async () => {
      const { auth } = crearDependencias({
        hashPorId: null,
      });

      await expect(auth.cambiarContrasena(cambio)).rejects.toMatchObject({
        status: 401,
        codigo: 'SESION_NO_VALIDA',
      });
    });
  });

  describe('verificarCredenciales', () => {
    test('acepta las credenciales correctas y devuelve solo el id', async () => {
      const usuario = {
        id: '42',
        contrasena_hash: 'hash-guardado',
        activo: true,
      };
      const { auth, usuarios, bcryptjs } = crearDependencias({ usuario });
      bcryptjs.compare.mockResolvedValue(true);

      await expect(
        auth.verificarCredenciales({
          tipo_documento: 'CC',
          numero_documento: 'A12345',
          contrasena: 'claveSegura1',
        })
      ).resolves.toEqual({ id: '42' });

      expect(usuarios.buscarPorDocumento).toHaveBeenCalledWith({
        tipo_documento: 'CC',
        numero_documento: 'A12345',
      });
      expect(bcryptjs.compare).toHaveBeenCalledWith('claveSegura1', 'hash-guardado');
    });

    test('devuelve el mismo 401 para documento inexistente, contraseña incorrecta y cuenta inactiva', async () => {
      const credenciales = {
        tipo_documento: 'CC',
        numero_documento: 'A12345',
        contrasena: 'claveIncorrecta1',
      };
      const casos = [
        { usuario: null, contrasenaValida: false },
        {
          usuario: { id: '42', contrasena_hash: 'hash-guardado', activo: true },
          contrasenaValida: false,
        },
        {
          usuario: { id: '43', contrasena_hash: 'otro-hash', activo: false },
          contrasenaValida: true,
        },
      ];
      const resultados = [];
      const bcryptjsMocks = [];

      for (const caso of casos) {
        const { auth, bcryptjs } = crearDependencias({ usuario: caso.usuario });
        bcryptjs.compare.mockResolvedValue(caso.contrasenaValida);
        bcryptjsMocks.push(bcryptjs);

        try {
          await auth.verificarCredenciales(credenciales);
        } catch (error) {
          resultados.push({
            status: error.status,
            body: {
              error: {
                codigo: error.codigo,
                mensaje: error.message,
              },
            },
          });
        }
      }

      expect(resultados).toHaveLength(3);
      expect(resultados[1]).toEqual(resultados[0]);
      expect(resultados[2]).toEqual(resultados[0]);
      expect(resultados[0]).toEqual({
        status: 401,
        body: {
          error: {
            codigo: 'CREDENCIALES_INVALIDAS',
            mensaje: 'Documento o contraseña incorrectos.',
          },
        },
      });
      expect(bcryptjsMocks[0].compare).toHaveBeenCalledWith(
        credenciales.contrasena,
        expect.stringMatching(/^\$2[aby]\$12\$/)
      );
      expect(bcryptjsMocks[1].compare).toHaveBeenCalledWith(
        credenciales.contrasena,
        'hash-guardado'
      );
      expect(bcryptjsMocks[2].compare).toHaveBeenCalledWith(
        credenciales.contrasena,
        'otro-hash'
      );
    });
  });
});
