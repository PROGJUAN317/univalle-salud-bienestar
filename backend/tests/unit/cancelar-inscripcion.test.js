const { crearServicioInscripciones } = require('../../src/services/inscripciones');

const datos = { inscripcionId: '100', canceladaPorId: '42' };

const ACTIVA = { id: '100', evento_id: '7', usuario_id: '42', estado: 'activa' };

function crearDependencias({
  inscripcion = ACTIVA,
  evento = { id: '7', cupos: 20, estado: 'activo' },
  cancelar = jest.fn(async (_client, { id, cancelada_por_id }) => ({
    ...ACTIVA,
    id,
    estado: 'cancelada',
    cancelada_por_id,
    cancelada_en: new Date(),
  })),
} = {}) {
  const client = { query: jest.fn().mockResolvedValue({}), release: jest.fn() };
  const pool = { connect: jest.fn().mockResolvedValue(client) };
  const eventos = { bloquearPorId: jest.fn().mockResolvedValue(evento) };
  const inscripciones = { buscarPorId: jest.fn().mockResolvedValue(inscripcion), cancelar };
  const servicio = crearServicioInscripciones({ pool, eventos, inscripciones });
  const sentencias = () => client.query.mock.calls.map(([sql]) => sql);

  return { servicio, client, eventos, inscripciones, sentencias };
}

describe('servicio cancelarInscripcion', () => {
  describe('válido', () => {
    test('cancela la inscripción activa, guarda quién la canceló y confirma', async () => {
      const { servicio, inscripciones, client, sentencias } = crearDependencias();

      await expect(servicio.cancelarInscripcion(datos)).resolves.toMatchObject({
        id: '100',
        estado: 'cancelada',
        cancelada_por_id: '42',
      });
      expect(inscripciones.cancelar).toHaveBeenCalledWith(client, { id: '100', cancelada_por_id: '42' });
      expect(sentencias()).toEqual(['BEGIN', 'COMMIT']);
      expect(client.release).toHaveBeenCalledTimes(1);
    });

    test('guarda al administrador cuando cancela la inscripción de otra persona', async () => {
      const { servicio, inscripciones } = crearDependencias();
      await servicio.cancelarInscripcion({ inscripcionId: '100', canceladaPorId: '1' });
      expect(inscripciones.cancelar).toHaveBeenCalledWith(expect.anything(), { id: '100', cancelada_por_id: '1' });
    });

    test('bloquea el evento de la inscripción antes de cancelarla', async () => {
      // Cancelar libera un cupo: igual que inscribirse, se serializa con el bloqueo del evento.
      const { servicio, eventos, inscripciones } = crearDependencias();
      await servicio.cancelarInscripcion(datos);
      expect(eventos.bloquearPorId).toHaveBeenCalledWith(expect.anything(), '7');
      const bloqueo = eventos.bloquearPorId.mock.invocationCallOrder[0];
      const cancelacion = inscripciones.cancelar.mock.invocationCallOrder[0];
      expect(bloqueo).toBeLessThan(cancelacion);
    });
  });

  describe('rechazo', () => {
    async function esperarRechazo(opciones, esperado) {
      const deps = crearDependencias(opciones);
      await expect(deps.servicio.cancelarInscripcion(datos)).rejects.toMatchObject(esperado);
      expect(deps.sentencias()).toEqual(['BEGIN', 'ROLLBACK']);
      expect(deps.client.release).toHaveBeenCalledTimes(1);
      return deps;
    }

    test('si la inscripción no existe', async () => {
      const deps = await esperarRechazo({ inscripcion: null }, {
        status: 404,
        codigo: 'INSCRIPCION_NO_ENCONTRADA',
        message: 'La inscripción no existe.',
      });
      expect(deps.inscripciones.cancelar).not.toHaveBeenCalled();
    });

    test('si la inscripción ya estaba cancelada', async () => {
      const deps = await esperarRechazo({ inscripcion: { ...ACTIVA, estado: 'cancelada' } }, {
        status: 409,
        codigo: 'INSCRIPCION_YA_CANCELADA',
        message: 'Esta inscripción ya fue cancelada.',
      });
      expect(deps.inscripciones.cancelar).not.toHaveBeenCalled();
    });

    test('si el evento está cancelado, la inscripción no se modifica (decisión 2)', async () => {
      const deps = await esperarRechazo({ evento: { id: '7', cupos: 20, estado: 'cancelado' } }, {
        status: 409,
        codigo: 'EVENTO_NO_DISPONIBLE',
        message: 'Este evento fue cancelado.',
      });
      expect(deps.inscripciones.cancelar).not.toHaveBeenCalled();
    });

    test('si otra petición la canceló mientras esta esperaba el bloqueo', async () => {
      // La lectura vio "activa", pero el UPDATE ya no la encuentra activa y devuelve null.
      await esperarRechazo({ cancelar: jest.fn().mockResolvedValue(null) }, {
        status: 409,
        codigo: 'INSCRIPCION_YA_CANCELADA',
        message: 'Esta inscripción ya fue cancelada.',
      });
    });

    test('un error inesperado de la base se propaga sin cambiarlo', async () => {
      const falla = new Error('conexión perdida');
      const deps = crearDependencias({ cancelar: jest.fn().mockRejectedValue(falla) });
      await expect(deps.servicio.cancelarInscripcion(datos)).rejects.toBe(falla);
      expect(deps.sentencias()).toEqual(['BEGIN', 'ROLLBACK']);
    });
  });

  describe('límite', () => {
    test('ya cancelada y con el evento cancelado: informa que la inscripción ya fue cancelada', async () => {
      const deps = crearDependencias({
        inscripcion: { ...ACTIVA, estado: 'cancelada' },
        evento: { id: '7', cupos: 20, estado: 'cancelado' },
      });
      await expect(deps.servicio.cancelarInscripcion(datos)).rejects.toMatchObject({
        codigo: 'INSCRIPCION_YA_CANCELADA',
      });
    });
  });
});
