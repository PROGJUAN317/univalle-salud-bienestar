jest.mock('../../src/repositories/citas', () => ({
  crear: jest.fn(),
  listarActivasDelProfesional: jest.fn(),
}));
jest.mock('../../src/repositories/profesionales', () => ({
  buscarPorId: jest.fn(),
}));
jest.mock('../../src/repositories/usuarios', () => ({
  crearRepositorioUsuarios: jest.fn(),
}));
jest.mock('../../src/services/rules/franja-horaria', () => {
  const regla = jest.requireActual('../../src/services/rules/franja-horaria');
  return {
    ...regla,
    calcularFin: jest.fn(regla.calcularFin),
  };
});

const citasRepository = require('../../src/repositories/citas');
const profesionalesRepository = require('../../src/repositories/profesionales');
const { crearRepositorioUsuarios } = require('../../src/repositories/usuarios');
const { calcularFin } = require('../../src/services/rules/franja-horaria');
const { ConflictoDeHorario } = require('../../src/errors/conflicto-de-horario');
const { agendarCita } = require('../../src/services/agendar-cita');

const db = {};
const AHORA = new Date('2026-12-01T10:00:00-05:00');
const calcularFinOriginal = jest.requireActual('../../src/services/rules/franja-horaria').calcularFin;
const usuariosRepository = { buscarUsuarioAutenticadoPorId: jest.fn() };
const profesionalActivo = {
  id: '30',
  usuario_id: '40',
  especialidad: 'psicologia',
  activo: true,
};
const citaCreada = { id: '80', estado: 'activa' };

function datosSolicitud(cambios = {}) {
  return {
    titularId: '10',
    ejecutorId: '20',
    origen: 'administrativa',
    profesionalId: '30',
    inicio: '2026-12-07T10:00:00-05:00',
    motivo: 'Consulta de prueba',
    ...cambios,
  };
}

function agendar(datos) {
  return agendarCita(db, datos, AHORA);
}

async function esperarRechazo(datos, mensaje, codigo, crearEsperado = false) {
  await expect(agendar(datos)).resolves.toEqual({
    validar: false,
    mensaje,
    codigo,
  });
  if (crearEsperado) {
    expect(citasRepository.crear).toHaveBeenCalledTimes(1);
  } else {
    expect(citasRepository.crear).not.toHaveBeenCalled();
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  calcularFin.mockImplementation(calcularFinOriginal);
  profesionalesRepository.buscarPorId.mockResolvedValue(profesionalActivo);
  crearRepositorioUsuarios.mockReturnValue(usuariosRepository);
  usuariosRepository.buscarUsuarioAutenticadoPorId.mockResolvedValue({ id: '10', activo: true });
  citasRepository.listarActivasDelProfesional.mockResolvedValue([]);
  citasRepository.crear.mockResolvedValue(citaCreada);
});

describe('agendarCita', () => {
  test('agenda una cita y calcula su fin una hora después', async () => {
    const datos = datosSolicitud();
    const resultado = await agendar(datos);

    expect(resultado).toEqual({ validar: true, cita: citaCreada });
    expect(citasRepository.crear).toHaveBeenCalledTimes(1);
    const [cliente, cita] = citasRepository.crear.mock.calls[0];
    expect(cliente).toBe(db);
    expect(cita).toMatchObject({
      paciente_id: datos.titularId,
      profesional_id: datos.profesionalId,
      inicio: datos.inicio,
      motivo: datos.motivo,
      origen: datos.origen,
      creada_por_id: datos.ejecutorId,
    });
    expect(cita.fin.getTime()).toBe(Date.parse(datos.inicio) + 60 * 60 * 1000);
  });

  test('rechaza un fin calculado inválido antes de consultar los repositorios', async () => {
    const datos = datosSolicitud();
    calcularFin.mockReturnValue(new Date(datos.inicio));

    await esperarRechazo(
      datos,
      'La hora de fin debe ser posterior a la hora de inicio.',
      'HORAS_INVALIDAS'
    );

    expect(profesionalesRepository.buscarPorId).not.toHaveBeenCalled();
    expect(crearRepositorioUsuarios).not.toHaveBeenCalled();
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza una franja inválida antes de consultar los repositorios', async () => {
    await esperarRechazo(
      datosSolicitud({ inicio: '2026-12-06T10:00:00-05:00' }),
      'Las citas solo se pueden programar de lunes a sábado.',
      'FRANJA_INVALIDA'
    );

    expect(profesionalesRepository.buscarPorId).not.toHaveBeenCalled();
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza agendar una cita cuya fecha ya pasó', async () => {
    await esperarRechazo(
      datosSolicitud({ inicio: '2020-01-06T10:00:00-05:00' }),
      'La fecha y hora de inicio debe ser posterior al momento actual.',
      'FECHA_EN_EL_PASADO'
    );
    expect(profesionalesRepository.buscarPorId).not.toHaveBeenCalled();
  });

  test.each(['titularId', 'ejecutorId', 'profesionalId', 'inicio'])(
    'rechaza si falta %s',
    async (campo) => {
      const datos = datosSolicitud();
      delete datos[campo];

      await esperarRechazo(
        datos,
        'Completa el paciente, quien ejecuta la acción, el profesional y el inicio de la cita.',
        'DATOS_INVALIDOS'
      );
      expect(profesionalesRepository.buscarPorId).not.toHaveBeenCalled();
    }
  );

  test('rechaza un origen inválido', async () => {
    await esperarRechazo(
      datosSolicitud({ origen: 'telefono' }),
      'Selecciona un origen válido: autogestion o administrativa.',
      'DATOS_INVALIDOS'
    );
    expect(profesionalesRepository.buscarPorId).not.toHaveBeenCalled();
  });

  test('rechaza autogestión si el ejecutor no es el titular', async () => {
    await esperarRechazo(
      datosSolicitud({ origen: 'autogestion', ejecutorId: '11' }),
      'En autogestión, el paciente debe ser quien agenda la cita.',
      'DATOS_INVALIDOS'
    );
    expect(profesionalesRepository.buscarPorId).not.toHaveBeenCalled();
  });

  test('rechaza un profesional inexistente', async () => {
    profesionalesRepository.buscarPorId.mockResolvedValue(null);

    await esperarRechazo(
      datosSolicitud(),
      'El profesional indicado no existe.',
      'PROFESIONAL_NO_ENCONTRADO'
    );
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza un profesional inactivo', async () => {
    profesionalesRepository.buscarPorId.mockResolvedValue({
      ...profesionalActivo,
      activo: false,
    });

    await esperarRechazo(
      datosSolicitud(),
      'El profesional no está disponible para agendar citas.',
      'PROFESIONAL_INACTIVO'
    );
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test('rechaza que el titular sea el profesional', async () => {
    profesionalesRepository.buscarPorId.mockResolvedValue({
      ...profesionalActivo,
      usuario_id: '10',
    });

    await esperarRechazo(
      datosSolicitud({ titularId: 10 }),
      'No puedes agendar una cita contigo mismo como profesional.',
      'TITULAR_ES_PROFESIONAL'
    );
    expect(citasRepository.listarActivasDelProfesional).not.toHaveBeenCalled();
  });

  test.each([
    ['no existe', null],
    ['está inactivo', { id: '10', activo: false }],
  ])('rechaza al titular que %s', async (_caso, titular) => {
    usuariosRepository.buscarUsuarioAutenticadoPorId.mockResolvedValue(titular);

    await expect(agendar(datosSolicitud())).rejects.toMatchObject({
      status: 404,
      codigo: 'TITULAR_NO_ENCONTRADO',
      message: 'La persona indicada no existe o no está activa.',
    });

    expect(usuariosRepository.buscarUsuarioAutenticadoPorId).toHaveBeenCalledWith('10');
    expect(citasRepository.crear).not.toHaveBeenCalled();
  });

  test('rechaza un cruce encontrado en la comprobación previa', async () => {
    citasRepository.listarActivasDelProfesional.mockResolvedValue([{
      id: '70',
      profesional_id: '30',
      inicio: '2026-12-07T10:00:00-05:00',
      fin: '2026-12-07T11:00:00-05:00',
      estado: 'activa',
    }]);

    await esperarRechazo(
      datosSolicitud(),
      'El profesional ya tiene una cita en ese horario. Elige otro horario.',
      'CONFLICTO_HORARIO'
    );
  });

  test('acepta una cita pegada a la que termina a las 10:00', async () => {
    citasRepository.listarActivasDelProfesional.mockResolvedValue([{
      id: '70',
      profesional_id: '30',
      inicio: '2026-12-07T09:00:00-05:00',
      fin: '2026-12-07T10:00:00-05:00',
      estado: 'activa',
    }]);

    await expect(agendar(datosSolicitud())).resolves.toEqual({
      validar: true,
      cita: citaCreada,
    });
    expect(citasRepository.crear).toHaveBeenCalledTimes(1);
  });

  test('ignora citas canceladas en la comprobación previa', async () => {
    citasRepository.listarActivasDelProfesional.mockResolvedValue([{
      id: '70',
      profesional_id: '30',
      inicio: '2026-12-07T10:00:00-05:00',
      fin: '2026-12-07T11:00:00-05:00',
      estado: 'cancelada',
    }]);

    await expect(agendar(datosSolicitud())).resolves.toEqual({
      validar: true,
      cita: citaCreada,
    });
    expect(citasRepository.crear).toHaveBeenCalledTimes(1);
  });

  test('traduce la carrera protegida por la restricción de la base', async () => {
    citasRepository.crear.mockRejectedValue(
      new ConflictoDeHorario(Object.assign(new Error('exclusion violation'), { code: '23P01' }))
    );

    await esperarRechazo(
      datosSolicitud(),
      'El profesional ya tiene una cita en ese horario. Elige otro horario.',
      'CONFLICTO_HORARIO',
      true
    );
    expect(citasRepository.listarActivasDelProfesional).toHaveBeenCalledTimes(1);
    expect(citasRepository.crear).toHaveBeenCalledTimes(1);
  });

  test('propaga errores de crear distintos de ConflictoDeHorario', async () => {
    const error = Object.assign(new Error('database connection failure'), { code: '08006' });
    citasRepository.crear.mockRejectedValue(error);

    await expect(agendar(datosSolicitud())).rejects.toBe(error);
  });

  test('traduce una llave foránea inválida de INSERT a titular no encontrado', async () => {
    const error = Object.assign(new Error('foreign key violation'), { code: '23503' });
    citasRepository.crear.mockRejectedValue(error);

    await expect(agendar(datosSolicitud())).rejects.toMatchObject({
      status: 404,
      codigo: 'TITULAR_NO_ENCONTRADO',
      message: 'La persona indicada no existe o no está activa.',
    });
  });
});
