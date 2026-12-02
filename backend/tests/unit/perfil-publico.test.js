const { perfilPublico } = require('../../src/services/auth');

describe('perfilPublico', () => {
  test('copia exactamente los ocho campos públicos permitidos', () => {
    const fila = {
      id: '42',
      nombre_completo: 'Ana Prueba',
      correo: 'ana@correounivalle.edu.co',
      tipo_documento: 'CC',
      numero_documento: '12345678',
      rol: 'paciente',
      vinculo: 'estudiante',
      debe_cambiar_contrasena: true,
      fecha_nacimiento: '1995-06-15',
      activo: true,
      creado_en: '2026-01-01T00:00:00.000Z',
      contrasena_hash: 'hash-interno',
      telefono: '3001234567',
    };

    const perfil = perfilPublico(fila);

    expect(Object.keys(perfil)).toEqual([
      'id',
      'nombre_completo',
      'correo',
      'tipo_documento',
      'numero_documento',
      'rol',
      'vinculo',
      'debe_cambiar_contrasena',
    ]);
    expect(perfil).toEqual({
      id: '42',
      nombre_completo: 'Ana Prueba',
      correo: 'ana@correounivalle.edu.co',
      tipo_documento: 'CC',
      numero_documento: '12345678',
      rol: 'paciente',
      vinculo: 'estudiante',
      debe_cambiar_contrasena: true,
    });
  });
});
