const { cambioContrasenaSchema, registroSchema } = require('../../src/schemas/auth');

const datosValidos = {
  tipo_documento: 'CC',
  numero_documento: '1234AB',
  nombre_completo: '  Ana Prueba  ',
  correo: 'ana.prueba@correounivalle.edu.co',
  fecha_nacimiento: '1995-06-15',
  vinculo: 'estudiante',
  contrasena: 'claveSegura1',
};

describe('registroSchema', () => {
  test('acepta datos válidos y excluye campos no definidos', () => {
    const resultado = registroSchema.safeParse({
      ...datosValidos,
      rol: 'administrador',
      telefono: '3001234567',
    });

    expect(resultado.success).toBe(true);
    expect(resultado.data.nombre_completo).toBe('Ana Prueba');
    expect(resultado.data).not.toHaveProperty('rol');
    expect(resultado.data).not.toHaveProperty('telefono');
  });

  test('explica el formato requerido para el número de documento', () => {
    const resultado = registroSchema.safeParse({
      ...datosValidos,
      numero_documento: '12 34',
    });

    expect(resultado.success).toBe(false);
    expect(resultado.error.issues).toContainEqual(
      expect.objectContaining({
        path: ['numero_documento'],
        message: 'Escribe entre 4 y 20 letras o números, sin espacios ni símbolos.',
      })
    );
  });

  test('rechaza correos fuera del dominio institucional con una corrección clara', () => {
    const resultado = registroSchema.safeParse({
      ...datosValidos,
      correo: 'ana@example.com',
    });

    expect(resultado.success).toBe(false);
    expect(resultado.error.issues).toContainEqual(
      expect.objectContaining({
        path: ['correo'],
        message: 'Usa un correo que termine en @correounivalle.edu.co.',
      })
    );
  });

  test('rechaza fechas inexistentes y futuras', () => {
    for (const fecha of ['2025-02-30', '2999-01-01']) {
      const resultado = registroSchema.safeParse({
        ...datosValidos,
        fecha_nacimiento: fecha,
      });

      expect(resultado.success).toBe(false);
      expect(resultado.error.issues[0].path).toEqual(['fecha_nacimiento']);
    }
  });

  test('exige contraseña de al menos 8 caracteres con letra y número', () => {
    for (const contrasena of ['abc123', 'abcdefgh', '12345678']) {
      const resultado = registroSchema.safeParse({
        ...datosValidos,
        contrasena,
      });

      expect(resultado.success).toBe(false);
      expect(resultado.error.issues[0].path).toEqual(['contrasena']);
      expect(resultado.error.issues[0].message).toContain('contraseña');
    }
  });

  test('rechaza tipos de documento y vínculos no permitidos', () => {
    const resultado = registroSchema.safeParse({
      ...datosValidos,
      tipo_documento: 'XX',
      vinculo: 'docente',
    });

    expect(resultado.success).toBe(false);
    expect(resultado.error.issues.map((issue) => issue.path[0])).toEqual(
      expect.arrayContaining(['tipo_documento', 'vinculo'])
    );
  });

  test('indica en español qué campos obligatorios hacen falta', () => {
    const resultado = registroSchema.safeParse({});

    expect(resultado.success).toBe(false);
    expect(resultado.error.issues.map((issue) => issue.message)).toEqual(
      expect.arrayContaining([
        'Elige CC, TI, CE o PA como tipo de documento.',
        'Escribe tu número de documento.',
        'Escribe tu nombre completo.',
        'Escribe tu correo institucional.',
        'Escribe tu fecha de nacimiento con formato AAAA-MM-DD.',
        'Elige estudiante o trabajador como vínculo.',
        'Escribe una contraseña de al menos 8 caracteres.',
      ])
    );
  });
});

describe('cambioContrasenaSchema', () => {
  test('requiere la contraseña actual y la nueva', () => {
    const resultado = cambioContrasenaSchema.safeParse({});

    expect(resultado.success).toBe(false);
    expect(resultado.error.issues.map((issue) => issue.path[0])).toEqual(
      expect.arrayContaining(['contrasena_actual', 'contrasena_nueva'])
    );
  });

  test('aplica a la nueva contraseña exactamente la política del registro', () => {
    for (const [contrasena, valida] of [
      ['clave123', true],
      ['clave12', false],
      ['claveabc', false],
    ]) {
      const resultadoRegistro = registroSchema.safeParse({
        ...datosValidos,
        contrasena,
      });
      const resultadoCambio = cambioContrasenaSchema.safeParse({
        contrasena_actual: 'anterior123',
        contrasena_nueva: contrasena,
      });

      expect(resultadoRegistro.success).toBe(valida);
      expect(resultadoCambio.success).toBe(valida);
    }
  });
});
