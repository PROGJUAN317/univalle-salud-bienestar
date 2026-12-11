const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');

module.exports = function cronogramaRouter({
  usuariosRepository,
  config,
  logger,
  servicioCitas,
}) {
  const router = Router();
  const protegida = crearProtegida({ usuariosRepository, config, logger });

  router.get('/', ...protegida('citas:cronograma'), async (req, res) => {
    const citas = await servicioCitas.listarCronograma(req.usuario);
    res.set('Cache-Control', 'no-store').json({ citas });
  });

  return router;
};
