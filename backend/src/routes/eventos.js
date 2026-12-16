const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');
const {
  eventoIdSchema,
  crearEventoSchema,
  editarEventoSchema,
  inscribirseSchema,
} = require('../schemas/eventos');
const { resolverTitular } = require('../services/permisos');

// Las rutas no llevan lógica de negocio: validan la entrada, llaman al servicio y responden.
// Los cupos cambian con cada inscripción, así que las respuestas no se guardan en caché.
module.exports = function eventosRouter({
  usuariosRepository,
  config,
  logger,
  servicioEventos,
  servicioInscripciones,
}) {
  const router = Router();
  const protegida = crearProtegida({ usuariosRepository, config, logger });

  router.get('/', ...protegida('eventos:consultar'), async (_req, res) => {
    const eventos = await servicioEventos.listarEventos();
    res.set('Cache-Control', 'no-store').json({ eventos });
  });

  // Quién crea el evento sale de la sesión, nunca del cuerpo.
  router.post('/', ...protegida('eventos:gestionar'), async (req, res) => {
    const datos = crearEventoSchema.parse(req.body);
    const evento = await servicioEventos.crearEvento({ ...datos, creadoPorId: req.usuario.id });
    res.set('Cache-Control', 'no-store').status(201).json({ evento });
  });

  router.get('/:id', ...protegida('eventos:consultar'), async (req, res) => {
    const { id } = eventoIdSchema.parse(req.params);
    const evento = await servicioEventos.obtenerEvento(id);
    res.set('Cache-Control', 'no-store').json({ evento });
  });

  // Edición parcial, solo el administrador. Los campos que no son editables (estado, id,
  // creado_por_id) se descartan; para cancelar está DELETE.
  router.patch('/:id', ...protegida('eventos:gestionar'), async (req, res) => {
    const { id } = eventoIdSchema.parse(req.params);
    const cambios = editarEventoSchema.parse(req.body ?? {});
    const evento = await servicioEventos.editarEvento(id, cambios, req.usuario.id);
    res.set('Cache-Control', 'no-store').json({ evento });
  });

  // Cancela sin borrar, igual que DELETE /api/inscripciones/:id: el evento queda en estado
  // cancelado y conserva sus inscripciones. Solo el administrador (eventos:gestionar).
  router.delete('/:id', ...protegida('eventos:gestionar'), async (req, res) => {
    const { id } = eventoIdSchema.parse(req.params);
    const evento = await servicioEventos.cancelarEvento(id, req.usuario.id);
    res.set('Cache-Control', 'no-store').json({ evento });
  });

  // Quiénes están inscritos, con su nombre. Solo el administrador (eventos:gestionar).
  router.get('/:id/inscripciones', ...protegida('eventos:gestionar'), async (req, res) => {
    const { id } = eventoIdSchema.parse(req.params);
    const participantes = await servicioEventos.listarParticipantes(id);
    res.set('Cache-Control', 'no-store').json({ participantes });
  });

  // El titular sale de resolverTitular, nunca directamente del cuerpo: sin titular_id es
  // quien tiene la sesión, y solo el administrador puede inscribir a otra persona.
  router.post('/:id/inscripciones', ...protegida('eventos:inscribirse'), async (req, res) => {
    const { id } = eventoIdSchema.parse(req.params);
    const { titular_id: titularSolicitado } = inscribirseSchema.parse(req.body ?? {});
    const { titularId, origen } = resolverTitular(req.usuario, titularSolicitado);
    const inscripcion = await servicioInscripciones.inscribirse({
      eventoId: id,
      titularId,
      ejecutadaPorId: req.usuario.id,
      origen,
    });
    res.set('Cache-Control', 'no-store').status(201).json({ inscripcion });
  });

  return router;
};
