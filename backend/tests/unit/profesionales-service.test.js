const { crearServicioProfesionales } = require('../../src/services/profesionales');

const datosProfesional = {
  tipo_documento: 'CC',
  numero_documento: '1234AB',
  nombre_completo: 'Ana Prueba',
  fecha_nacimiento: '1995-06-15',
  correo: 'ana.prueba@correounivalle.edu.co',
  especialidad: 'odontologia',
};

function crearDependencias({ crearUsuario, crearProfesional } = {}) {
  const db = {};
  const cliente = {};
  const usuarios = {
    crear: crearUsuario || jest.fn().mockResolvedValue({ id: '42' }),
  };
  const usuariosRepositoryFactory = jest.fn().mockReturnValue(usuarios);
  const profesionalesRepository = {
    crear: crearProfesional || jest.fn().mockResolvedValue({
      id: '8',
      usuario_id: '42',
      especialidad: datosProfesional.especialidad,
    }),
  };
  const ejecutarTransaccion = jest.fn((_db, operacion) => operacion(cliente));
  const auditoria = { registrar: jest.fn() };
  const bcryptjs = { hash: jest.fn().mockResolvedValue('hash-bcrypt-prueba') };
  const generarTemporal = jest.fn().mockReturnValue('Abcdef234567');
  const servicio = crearServicioProfesionales({
    db,
    usuariosRepositoryFactory,
    profesionalesRepository,
    auditoria,
    ejecutarTransaccion,
    bcryptjs,
    generarTemporal,
  });

  return {
    bcryptjs,
    cliente,
    db,
    ejecutarTransaccion,
    generarTemporal,
    profesionalesRepository,
    servicio,
    usuarios,
    usuariosRepositoryFactory,
  };
}

describe('servicio de profesionales: creación', () => {
  test('crea un usuario profesional trabajador y activo dentro de la transacción', async () => {
    const dependencias = crearDependencias();

    await expect(
      dependencias.servicio.crearProfesional({
        ...datosProfesional,
        rol: 'administrador',
        vinculo: 'estudiante',
        contrasena: 'NoUsarEsta123',
        activo: false,
      })
    ).resolves.toEqual({
      profesional: {
        id: '8',
        usuario_id: '42',
        nombre_completo: 'Ana Prueba',
        especialidad: 'odontologia',
      },
      contrasena_temporal: 'Abcdef234567',
    });

    expect(dependencias.generarTemporal).toHaveBeenCalledTimes(1);
    expect(dependencias.bcryptjs.hash).toHaveBeenCalledWith('Abcdef234567', 12);
    expect(dependencias.ejecutarTransaccion).toHaveBeenCalledWith(
      dependencias.db,
      expect.any(Function)
    );
    expect(dependencias.usuariosRepositoryFactory).toHaveBeenCalledWith(dependencias.cliente);
    expect(dependencias.usuarios.crear).toHaveBeenCalledWith({
      tipo_documento: datosProfesional.tipo_documento,
      numero_documento: datosProfesional.numero_documento,
      nombre_completo: datosProfesional.nombre_completo,
      fecha_nacimiento: datosProfesional.fecha_nacimiento,
      correo: datosProfesional.correo,
      contrasena_hash: 'hash-bcrypt-prueba',
      rol: 'profesional',
      vinculo: 'trabajador',
      activo: true,
      debe_cambiar_contrasena: true,
    });
    expect(dependencias.profesionalesRepository.crear).toHaveBeenCalledWith(
      dependencias.cliente,
      { usuario_id: '42', especialidad: 'odontologia' }
    );
    expect(dependencias.usuarios.crear.mock.calls[0][0]).not.toHaveProperty('contrasena');
    expect(dependencias.usuarios.crear.mock.calls[0][0]).not.toHaveProperty('rol', 'administrador');
  });

  test('traduce una colisión de documento o correo al mismo error del registro', async () => {
    const errorDuplicado = Object.assign(new Error('restricción única'), { code: '23505' });
    const dependencias = crearDependencias({
      crearUsuario: jest.fn().mockRejectedValue(errorDuplicado),
    });

    await expect(dependencias.servicio.crearProfesional(datosProfesional)).rejects.toMatchObject({
      status: 409,
      codigo: 'CUENTA_EXISTENTE',
      message:
        'Ya existe una cuenta con el documento o el correo ingresados. Si ya te registraste, inicia sesión.',
    });
    expect(dependencias.profesionalesRepository.crear).not.toHaveBeenCalled();
  });

  test('propaga errores que no sean de unicidad', async () => {
    const errorBaseDatos = Object.assign(new Error('conexión interrumpida'), { code: '08006' });
    const dependencias = crearDependencias({
      crearUsuario: jest.fn().mockRejectedValue(errorBaseDatos),
    });

    await expect(
      dependencias.servicio.crearProfesional(datosProfesional)
    ).rejects.toBe(errorBaseDatos);
  });
});
