const {
  reprogramarCitaSchema,
  cancelarCitaSchema,
  filtrosCitasSchema,
  filtrosCronogramaSchema,
} = require('../../src/schemas/citas');

describe('reprogramarCitaSchema', () => {
  test('acepta fecha ISO con zona horaria y motivo opcional de hasta 500 caracteres', () => {
    expect(reprogramarCitaSchema.parse({
      inicio: '2026-12-12T19:00:00-05:00',
      motivo: 'a'.repeat(500),
    })).toEqual({
      inicio: '2026-12-12T19:00:00-05:00',
      motivo: 'a'.repeat(500),
    });
    expect(reprogramarCitaSchema.parse({
      inicio: '2026-12-12T19:00:00-05:00',
    })).toEqual({ inicio: '2026-12-12T19:00:00-05:00' });
  });

  test.each([
    {},
    { inicio: '2026-12-12T19:00:00' },
    { inicio: 'no-es-fecha' },
    { inicio: '2026-12-12T19:00:00-05:00', motivo: 'a'.repeat(501) },
  ])('rechaza fecha o motivo inválido: %p', (cuerpo) => {
    expect(reprogramarCitaSchema.safeParse(cuerpo).success).toBe(false);
  });
});

describe('cancelarCitaSchema', () => {
  test('recorta espacios y acepta un motivo de hasta 500 caracteres', () => {
    expect(cancelarCitaSchema.parse({ motivo: '  Solicitud de cancelación  ' })).toEqual({
      motivo: 'Solicitud de cancelación',
    });
    expect(cancelarCitaSchema.parse({ motivo: 'a'.repeat(500) })).toEqual({
      motivo: 'a'.repeat(500),
    });
  });

  test.each([
    {},
    { motivo: '   ' },
    { motivo: 'a'.repeat(501) },
  ])('rechaza motivo ausente, vacío o demasiado largo: %p', (cuerpo) => {
    expect(cancelarCitaSchema.safeParse(cuerpo).success).toBe(false);
  });
});

describe('filtrosCitasSchema', () => {
  test('aplica paginación por defecto y acepta valores dentro del límite', () => {
    expect(filtrosCitasSchema.parse({})).toEqual({ limite: 50, pagina: 1 });
    expect(filtrosCitasSchema.parse({ limite: '25', pagina: '2' })).toEqual({
      limite: 25,
      pagina: 2,
    });
  });

  test.each([
    { limite: '0' },
    { limite: '101' },
    { pagina: '0' },
    { pagina: '1.5' },
  ])('rechaza paginación inválida: %p', (filtros) => {
    expect(filtrosCitasSchema.safeParse(filtros).success).toBe(false);
  });
});

describe('filtrosCronogramaSchema', () => {
  test('acepta un rango inclusivo de hasta 31 días', () => {
    expect(filtrosCronogramaSchema.safeParse({
      desde: '2026-02-01',
      hasta: '2026-03-03',
    }).success).toBe(true);
  });

  test.each([
    { desde: '2026-02-01' },
    { desde: '2026-02-02', hasta: '2026-02-01' },
    { desde: '2026-02-01', hasta: '2026-03-04' },
    { desde: '2026-02-30', hasta: '2026-03-01' },
  ])('rechaza rango incompleto o inválido: %p', (filtros) => {
    expect(filtrosCronogramaSchema.safeParse(filtros).success).toBe(false);
  });
});
