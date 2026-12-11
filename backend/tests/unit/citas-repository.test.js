const {
  crear,
  reprogramar,
} = require('../../src/repositories/citas');
const { ConflictoDeHorario } = require('../../src/errors/conflicto-de-horario');

const operaciones = [
  ['crear', crear, {
    paciente_id: '10',
    profesional_id: '20',
    inicio: '2026-12-07T10:00:00-05:00',
    fin: '2026-12-07T11:00:00-05:00',
    origen: 'autogestion',
    creada_por_id: '10',
  }],
  ['reprogramar', reprogramar, {
    id: '30',
    inicio: '2026-12-07T10:00:00-05:00',
    fin: '2026-12-07T11:00:00-05:00',
  }],
];

describe.each(operaciones)('repositorio de citas: %s', (_nombre, operacion, datos) => {
  test.each([
    ['violación de exclusión', '23P01'],
    ['deadlock', '40P01'],
  ])('convierte %s en ConflictoDeHorario', async (_caso, codigo) => {
    const error = Object.assign(new Error('fallo de PostgreSQL'), { code: codigo });
    const db = { query: jest.fn().mockRejectedValue(error) };

    const conflicto = await operacion(db, datos).catch((rechazo) => rechazo);

    expect(conflicto).toBeInstanceOf(ConflictoDeHorario);
    expect(conflicto.codigo).toBe('CONFLICTO_HORARIO');
    expect(conflicto.cause).toBe(error);
  });

  test('propaga los demás errores de PostgreSQL', async () => {
    const error = Object.assign(new Error('error inesperado'), { code: '23503' });
    const db = { query: jest.fn().mockRejectedValue(error) };

    await expect(operacion(db, datos)).rejects.toBe(error);
  });
});
