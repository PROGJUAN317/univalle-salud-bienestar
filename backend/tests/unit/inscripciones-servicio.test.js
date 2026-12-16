const { InscripcionDuplicada } = require('../../src/repositories/inscripciones');
const { crearServicioInscripciones } = require('../../src/services/inscripciones');

const AHORA = new Date('2026-12-07T10:00:00-05:00');
const FUTURO = new Date('2026-12-20T10:00:00-05:00');

const datos = {
  eventoId: '7',
  titularId: '42',
  ejecutadaPorId: '42',
  origen: 'autogestion',
};

function crearDependencias({
  evento = { id: '7', cupos: 20, estado: 'activo', fecha_hora: FUTURO },
  titular = { id: '42', activo: true },
  existente = null,
  activas = 0,
  crear = jest.fn(async (_client, fila) => ({ id: '100', estado: 'activa', ...fila })),
} = {}) {
  const client = { query: jest.fn().mockResolvedValue({}), release: jest.fn() };
  const pool = { connect: jest.fn().mockResolvedValue(client) };
  const eventos = { bloquearPorId: jest.fn().mockResolvedValue(evento) };
  const inscripciones = {
    buscarActivaPorEventoYUsuario: jest.fn().mockResolvedValue(existente),
    contarActivasPorEvento: jest.fn().mockResolvedValue(activas),
    crear,
  };
  const usuarios = { buscarUsuarioAutenticadoPorId: jest.fn().mockResolvedValue(titular) };
  const servicio = crearServicioInscripciones({
    pool,
    eventos,
    inscripciones,
    auditoria: { registrar: jest.fn() },
    usuariosDe: () => usuarios,
    ahora: () => AHORA,
  });
  const sentencias = () => client.query.mock.calls.map(([sql]) => sql);

  return { servicio, client, eventos, inscripciones, usuarios, sentencias };
}

describe('servicio inscribirse', () => {
  describe('válido', () => {
    test('con 19 de 20 cupos ocupados guarda la inscripción y confirma', async () => {
      const { servicio, inscripciones, client, sentencias } = crearDependencias({ activas: 19 });

      await expect(servicio.inscribirse(datos)).resolves.toMatchObject({ id: '100', estado: 'activa' });
      expect(inscripciones.crear).toHaveBeenCalledWith(client, {
        evento_id: '7',
        usuario_id: '42',
        origen: 'autogestion',
        inscrita_por_id: '42',
      });
      expect(sentencias()).toEqual(['BEGIN', 'COMMIT']);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    test('guarda quién ejecutó una inscripción administrativa', async () => {
      const { servicio, inscripciones } = crearDependencias();
      await servicio.inscribirse({ ...datos, ejecutadaPorId: '1', origen: 'administrativa' });
      expect(inscripciones.crear).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
        usuario_id: '42',
        origen: 'administrativa',
        inscrita_por_id: '1',
      }));
    });

    test('acepta cuando una cancelación liberó el cupo (solo cuentan las activas)', async () => {
      const { servicio, inscripciones } = crearDependencias({ evento: { id: '7', cupos: 1, estado: 'activo', fecha_hora: FUTURO }, activas: 0 });
      await expect(servicio.inscribirse(datos)).resolves.toBeDefined();
      expect(inscripciones.contarActivasPorEvento).toHaveBeenCalledWith(expect.anything(), '7');
    });

    test('acepta aunque la persona tenga una inscripción activa en otro evento', async () => {
      // El repositorio busca por evento y persona: la de otro evento no aparece.
      const { servicio, inscripciones } = crearDependencias({ existente: null });
      await expect(servicio.inscribirse(datos)).resolves.toBeDefined();
      expect(inscripciones.buscarActivaPorEventoYUsuario).toHaveBeenCalledWith(expect.anything(), {
        evento_id: '7',
        usuario_id: '42',
      });
    });

    test('bloquea el evento antes de contar los cupos', async () => {
      const { servicio, eventos, inscripciones } = crearDependencias();
      await servicio.inscribirse(datos);
      const bloqueo = eventos.bloquearPorId.mock.invocationCallOrder[0];
      const conteo = inscripciones.contarActivasPorEvento.mock.invocationCallOrder[0];
      expect(bloqueo).toBeLessThan(conteo);
    });
  });

  describe('rechazo', () => {
    async function esperarRechazo(opciones, esperado) {
      const deps = crearDependencias(opciones);
      await expect(deps.servicio.inscribirse(datos)).rejects.toMatchObject(esperado);
      expect(deps.inscripciones.crear).not.toHaveBeenCalled();
      expect(deps.sentencias()).toEqual(['BEGIN', 'ROLLBACK']);
      expect(deps.client.release).toHaveBeenCalledTimes(1);
    }

    test('con 20 de 20 cupos ocupados', () => esperarRechazo({ activas: 20 }, {
      status: 409,
      codigo: 'CUPOS_AGOTADOS',
      message: 'Este evento ya no tiene cupos disponibles.',
    }));

    test('si la persona ya tiene una inscripción activa en el evento', () => esperarRechazo(
      { existente: { id: '99', evento_id: '7', usuario_id: '42', estado: 'activa' } },
      { status: 409, codigo: 'INSCRIPCION_DUPLICADA', message: 'Ya tienes una inscripción activa en este evento.' }
    ));

    test('el duplicado se informa antes que la falta de cupos', () => esperarRechazo(
      { activas: 20, existente: { id: '99', evento_id: '7', usuario_id: '42', estado: 'activa' } },
      { codigo: 'INSCRIPCION_DUPLICADA' }
    ));

    test('si el evento no existe', () => esperarRechazo({ evento: null }, {
      status: 404,
      codigo: 'EVENTO_NO_ENCONTRADO',
    }));

    test('si el evento está cancelado', () => esperarRechazo(
      { evento: { id: '7', cupos: 20, estado: 'cancelado', fecha_hora: FUTURO } },
      { status: 409, codigo: 'EVENTO_NO_DISPONIBLE', message: 'Este evento fue cancelado.' }
    ));

    test('si el evento ya pasó', () => esperarRechazo(
      { evento: { id: '7', cupos: 20, estado: 'activo', fecha_hora: new Date('2026-12-06T10:00:00-05:00') } },
      { status: 409, codigo: 'EVENTO_NO_DISPONIBLE', message: 'Este evento ya ocurrió.' }
    ));

    test.each([
      ['no existe', null],
      ['está inactivo', { id: '42', activo: false }],
    ])('si el titular %s', (_caso, titular) => esperarRechazo({ titular }, {
      status: 404,
      codigo: 'TITULAR_NO_ENCONTRADO',
    }));

    test('si el índice único rechaza un duplicado, responde el mismo mensaje', async () => {
      const crear = jest.fn().mockRejectedValue(new InscripcionDuplicada());
      const { servicio, sentencias } = crearDependencias({ crear });
      await expect(servicio.inscribirse(datos)).rejects.toMatchObject({
        status: 409,
        codigo: 'INSCRIPCION_DUPLICADA',
        message: 'Ya tienes una inscripción activa en este evento.',
      });
      expect(sentencias()).toEqual(['BEGIN', 'ROLLBACK']);
    });

    test('un error inesperado de la base se propaga sin cambiarlo', async () => {
      const falla = new Error('conexión perdida');
      const { servicio, sentencias } = crearDependencias({ crear: jest.fn().mockRejectedValue(falla) });
      await expect(servicio.inscribirse(datos)).rejects.toBe(falla);
      expect(sentencias()).toEqual(['BEGIN', 'ROLLBACK']);
    });
  });

  describe('límite', () => {
    test('un evento que empieza justo ahora ya ocurrió', async () => {
      const { servicio, inscripciones } = crearDependencias({
        evento: { id: '7', cupos: 20, estado: 'activo', fecha_hora: new Date(AHORA) },
      });
      await expect(servicio.inscribirse(datos)).rejects.toMatchObject({ message: 'Este evento ya ocurrió.' });
      expect(inscripciones.crear).not.toHaveBeenCalled();
    });

    test('un evento que empieza un segundo después de ahora todavía acepta', async () => {
      const { servicio } = crearDependencias({
        evento: { id: '7', cupos: 20, estado: 'activo', fecha_hora: new Date(AHORA.getTime() + 1000) },
      });
      await expect(servicio.inscribirse(datos)).resolves.toBeDefined();
    });

    test('el último cupo (cupos 1, ninguna activa) se acepta', async () => {
      const { servicio } = crearDependencias({ evento: { id: '7', cupos: 1, estado: 'activo', fecha_hora: FUTURO }, activas: 0 });
      await expect(servicio.inscribirse(datos)).resolves.toBeDefined();
    });
  });
});
