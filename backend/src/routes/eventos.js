const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');
const { eventoIdSchema, crearEventoSchema } = require('../schemas/eventos');

// Las rutas no llevan lógica de negocio: validan la entrada, llaman al servicio y responden.
// Los cupos cambian con cada inscripción, así que las respuestas no se guardan en caché.
module.exports = function eventosRouter({ usuariosRepository, config, logger, servicioEventos }) {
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

  return router;
};
