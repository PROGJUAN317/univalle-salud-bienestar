const { crearProfesionalSchema } = require('../../src/schemas/profesionales');
const { registroSchema } = require('../../src/schemas/auth');

const datosProfesional = {
  tipo_documento: 'CC',
  numero_documento: '1234AB',
  nombre_completo: '  Ana Prueba  ',
  correo: 'ana.prueba@correounivalle.edu.co',
  fecha_nacimiento: '1995-06-15',
  especialidad: 'psicologia',
};

describe('crearProfesionalSchema', () => {
  test('acepta los datos del registro y descarta campos ajenos', () => {
    const resultado = crearProfesionalSchema.safeParse({
      ...datosProfesional,
      rol: 'administrador',
      vinculo: 'estudiante',
      contrasena: 'claveSegura1',
      activo: false,
    });

    expect(resultado.success).toBe(true);
    expect(resultado.data).toEqual({
      ...datosProfesional,
      nombre_completo: 'Ana Prueba',
    });
  });

  test.each([
    ['tipo_documento', 'XX'],
    ['numero_documento', '12 34'],
    ['nombre_completo', '   '],
    ['correo', 'ana@example.com'],
    ['fecha_nacimiento', '2025-02-30'],
  ])('reutiliza la validación del registro para %s', (campo, valor) => {
    const entrada = { ...datosProfesional, [campo]: valor };
    const entradaRegistro = {
      ...entrada,
      vinculo: 'trabajador',
      contrasena: 'claveSegura1',
    };
    const resultadoProfesional = crearProfesionalSchema.safeParse(entrada);
    const resultadoRegistro = registroSchema.safeParse(entradaRegistro);

    expect(resultadoProfesional.success).toBe(false);
    expect(resultadoRegistro.success).toBe(false);
    expect(resultadoProfesional.error.issues[0]).toMatchObject({
      path: [campo],
      message: resultadoRegistro.error.issues.find((issue) => issue.path[0] === campo).message,
    });
  });

  test('solo permite las especialidades de psicología y odontología', () => {
    for (const especialidad of ['psicologia', 'odontologia']) {
      expect(
        crearProfesionalSchema.safeParse({ ...datosProfesional, especialidad }).success
      ).toBe(true);
    }

    const resultado = crearProfesionalSchema.safeParse({
      ...datosProfesional,
      especialidad: 'medicina',
    });

    expect(resultado.success).toBe(false);
    expect(resultado.error.issues[0]).toMatchObject({
      path: ['especialidad'],
      message: 'Elige psicología u odontología como especialidad.',
    });
  });
});
