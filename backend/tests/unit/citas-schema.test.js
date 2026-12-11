const {
  filtrosCitasSchema,
  filtrosCronogramaSchema,
} = require('../../src/schemas/citas');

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
