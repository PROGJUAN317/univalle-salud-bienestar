const { crearServicioEventos } = require('../../src/services/eventos');

const AHORA = new Date('2026-12-08T10:00:00-05:00');

const validos = {
  nombre: 'Taller de manejo del estrés',
  descripcion: 'Técnicas de respiración y pausas activas.',
  fecha_hora: '2026-12-20T15:00:00-05:00',
  cupos: 20,
  creadoPorId: '1',
};

function crearDependencias() {
  const db = { query: jest.fn() };
  const eventos = {
    crear: jest.fn(async (_db, fila) => ({ id: '7', estado: 'activo', ...fila })),
  };
  const servicio = crearServicioEventos({
    db,
    eventos,
    auditoria: { registrar: jest.fn() },
    enTransaccion: (cliente, operacion) => operacion(cliente),
    ahora: () => AHORA,
  });
  return { servicio, db, eventos };
}

async function esperarRechazo(datos, detalles) {
  const { servicio, eventos } = crearDependencias();
  await expect(servicio.crearEvento(datos)).rejects.toMatchObject({
    status: 400,
    codigo: 'DATOS_INVALIDOS',
    message: 'Hay datos por corregir.',
    detalles,
  });
  expect(eventos.crear).not.toHaveBeenCalled();
}

describe('servicio crearEvento', () => {
  describe('válido', () => {
    test('guarda el evento con quién lo creó', async () => {
      const { servicio, db, eventos } = crearDependencias();

      await expect(servicio.crearEvento(validos)).resolves.toMatchObject({ id: '7', estado: 'activo' });
      expect(eventos.crear).toHaveBeenCalledWith(db, {
        nombre: 'Taller de manejo del estrés',
        descripcion: 'Técnicas de respiración y pausas activas.',
        fecha_hora: new Date('2026-12-20T15:00:00-05:00'),
        cupos: 20,
        creado_por_id: '1',
      });
    });

    test('quita los espacios de los extremos y guarda sin descripción si llega vacía', async () => {
      const { servicio, eventos } = crearDependencias();
      await servicio.crearEvento({ ...validos, nombre: '  Yoga  ', descripcion: '   ' });
      expect(eventos.crear).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
        nombre: 'Yoga',
        descripcion: null,
      }));
    });

    test('una fecha sin zona horaria se entiende en hora de Colombia (America/Bogota)', async () => {
      const { servicio, eventos } = crearDependencias();
      await servicio.crearEvento({ ...validos, fecha_hora: '2026-12-20T15:00' });
      const [, fila] = eventos.crear.mock.calls[0];
      expect(fila.fecha_hora.toISOString()).toBe('2026-12-20T20:00:00.000Z');
    });
  });

  describe('rechazo', () => {
    test.each([
      ['falta', undefined],
      ['está vacío', ''],
      ['solo tiene espacios', '   '],
    ])('si el nombre %s', (_caso, nombre) => esperarRechazo({ ...validos, nombre }, [
      { campo: 'nombre', mensaje: 'Escribe el nombre del evento.' },
    ]));

    test.each([
      ['0', 0],
      ['negativos', -5],
      ['con decimales', 2.5],
      ['como texto', '20'],
      ['vacíos', undefined],
    ])('si los cupos son %s', (_caso, cupos) => esperarRechazo({ ...validos, cupos }, [
      { campo: 'cupos', mensaje: 'Los cupos deben ser un número entero mayor que 0.' },
    ]));

    test('si la fecha ya pasó', () => esperarRechazo({ ...validos, fecha_hora: '2026-12-01T10:00:00-05:00' }, [
      { campo: 'fecha_hora', mensaje: 'La fecha del evento debe ser futura.' },
    ]));

    test.each([
      ['falta', undefined],
      ['no es una fecha', 'mañana'],
      ['no tiene hora', '2026-12-20'],
      ['es un día que no existe (30 de febrero)', '2027-02-30T10:00'],
    ])('si la fecha %s', (_caso, fecha_hora) => esperarRechazo({ ...validos, fecha_hora }, [
      { campo: 'fecha_hora', mensaje: 'Indica la fecha y la hora del evento, por ejemplo 2026-12-20T15:00.' },
    ]));

    test('informa todos los campos por corregir a la vez', () => esperarRechazo(
      { ...validos, nombre: '', cupos: 0, fecha_hora: '2026-12-01T10:00:00-05:00' },
      [
        { campo: 'nombre', mensaje: 'Escribe el nombre del evento.' },
        { campo: 'cupos', mensaje: 'Los cupos deben ser un número entero mayor que 0.' },
        { campo: 'fecha_hora', mensaje: 'La fecha del evento debe ser futura.' },
      ]
    ));
  });

  describe('límite', () => {
    test('1 cupo es válido', async () => {
      const { servicio } = crearDependencias();
      await expect(servicio.crearEvento({ ...validos, cupos: 1 })).resolves.toMatchObject({ cupos: 1 });
    });

    test('un evento que empieza justo ahora no es futuro', () => esperarRechazo(
      { ...validos, fecha_hora: AHORA.toISOString() },
      [{ campo: 'fecha_hora', mensaje: 'La fecha del evento debe ser futura.' }]
    ));

    test('un evento que empieza un minuto después de ahora es válido', async () => {
      const { servicio } = crearDependencias();
      const enUnMinuto = new Date(AHORA.getTime() + 60000).toISOString();
      await expect(servicio.crearEvento({ ...validos, fecha_hora: enUnMinuto })).resolves.toBeDefined();
    });
  });
});
