const { crearRepositorioUsuarios } = require('../../src/repositories/usuarios');

describe('repositorio de usuarios: autenticación', () => {
  test('consulta el perfil público y el estado activo por clave primaria, sin leer el hash', async () => {
    const fila = {
      id: '42',
      nombre_completo: 'Ana Prueba',
      correo: 'ana@correounivalle.edu.co',
      tipo_documento: 'CC',
      numero_documento: '12345678',
      rol: 'paciente',
      vinculo: 'estudiante',
      debe_cambiar_contrasena: false,
      activo: true,
    };
    const db = { query: jest.fn().mockResolvedValue({ rows: [fila] }) };
    const usuariosRepository = crearRepositorioUsuarios(db);

    await expect(usuariosRepository.buscarUsuarioAutenticadoPorId('42')).resolves.toEqual(fila);

    const [sql, valores] = db.query.mock.calls[0];
    expect(sql).toContain('SELECT id, nombre_completo, correo, tipo_documento, numero_documento');
    expect(sql).toContain('debe_cambiar_contrasena, activo');
    expect(sql).toContain('WHERE id = $1');
    expect(sql).not.toContain('*');
    expect(sql).not.toContain('contrasena_hash');
    expect(sql).not.toContain('fecha_nacimiento');
    expect(sql).not.toContain('creado_en');
    expect(sql).not.toContain('telefono');
    expect(valores).toEqual(['42']);
  });
});
