const {
  crear,
  reprogramar,
  listar,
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

describe('repositorio de citas: listar', () => {
  test('aplica alcance, rango y paginación con parámetros SQL', async () => {
    const db = {
      query: jest.fn()
        .mockResolvedValueOnce({ rows: [{ total: '51' }] })
        .mockResolvedValueOnce({ rows: [{ id: '26' }] }),
    };
    const filtros = {
      profesionalUsuarioId: '22',
      incluirCitasComoPaciente: true,
      desde: '2026-12-01T00:00:00Z',
      hasta: '2026-12-31T23:59:59Z',
      limite: 25,
      offset: 25,
    };

    await expect(listar(db, filtros)).resolves.toEqual({
      datos: [{ id: '26' }],
      total: 51,
    });

    expect(db.query).toHaveBeenCalledTimes(2);
    const [consultaConteo, parametrosConteo] = db.query.mock.calls[0];
    const [consultaDatos, parametrosDatos] = db.query.mock.calls[1];
    expect(consultaConteo).toContain('p.usuario_id = $2');
    expect(consultaConteo).toContain('c.paciente_id = $2');
    expect(parametrosConteo).toEqual([
      null,
      '22',
      filtros.desde,
      filtros.hasta,
      true,
      false,
    ]);
    expect(parametrosDatos).toEqual([...parametrosConteo, 25, 25]);
    expect(consultaDatos).toContain('LIMIT $7 OFFSET $8');
    expect(consultaDatos).not.toContain('2026-12-01');
  });
});
