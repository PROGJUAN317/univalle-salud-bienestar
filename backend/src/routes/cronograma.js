const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');
const { filtrosCronogramaSchema } = require('../schemas/citas');

module.exports = function cronogramaRouter({
  usuariosRepository,
  config,
  logger,
  servicioCitas,
}) {
  const router = Router();
  const protegida = crearProtegida({ usuariosRepository, config, logger });

  router.get('/', ...protegida('citas:cronograma'), async (req, res) => {
    const filtros = filtrosCronogramaSchema.parse(req.query);
    const citas = await servicioCitas.listarCronograma(req.usuario, filtros);
    res.set('Cache-Control', 'no-store').json({ citas });
  });

  return router;
};
