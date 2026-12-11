jest.mock('../../src/repositories/citas', () => ({
  listar: jest.fn(),
  buscarParaConsultaPorId: jest.fn(),
}));
jest.mock('../../src/services/agendar-cita', () => ({
  agendarCita: jest.fn(),
}));

const citasRepository = require('../../src/repositories/citas');
const { crearServicioCitas } = require('../../src/services/citas');

const db = {};

beforeEach(() => {
  jest.clearAllMocks();
  citasRepository.listar.mockResolvedValue({ datos: [], total: 0 });
});

describe('servicio de citas', () => {
  test('lista con paginación predeterminada y devuelve el total', async () => {
    const servicio = crearServicioCitas({ db });
    citasRepository.listar.mockResolvedValue({ datos: [{ id: '1' }], total: 51 });

    await expect(servicio.listar({ id: '10', rol: 'paciente' }, {})).resolves.toEqual({
      datos: [{ id: '1' }],
      pagina: 1,
      limite: 50,
      total: 51,
    });
    expect(citasRepository.listar).toHaveBeenCalledWith(db, {
      pacienteId: '10',
      desde: undefined,
      hasta: undefined,
      hastaExclusiva: false,
      limite: 50,
      offset: 0,
    });
  });

  test('calcula la semana de lunes a domingo en America/Bogota', async () => {
    const servicio = crearServicioCitas({
      db,
      ahora: () => new Date('2026-03-04T12:00:00Z'),
    });

    await expect(
      servicio.listarCronograma({ id: '22', rol: 'profesional' })
    ).resolves.toEqual([]);

    expect(citasRepository.listar).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        profesionalUsuarioId: '22',
        incluirCitasComoPaciente: false,
        desde: new Date('2026-03-02T05:00:00Z'),
        hasta: new Date('2026-03-09T05:00:00Z'),
        hastaExclusiva: true,
        limite: null,
        offset: 0,
      })
    );
  });
});
