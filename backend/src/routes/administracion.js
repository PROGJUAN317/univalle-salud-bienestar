const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');
const { filtrosAuditoriaSchema } = require('../schemas/auditoria');

// Consultas de seguimiento, solo para administradores.
module.exports = function administracionRouter({
  usuariosRepository,
  config,
  logger,
  servicioAuditoria,
  servicioMetricas,
}) {
  const router = Router();
  const protegida = crearProtegida({ usuariosRepository, config, logger });

  router.get('/auditoria', ...protegida('auditoria:consultar'), async (req, res) => {
    const filtros = filtrosAuditoriaSchema.parse(req.query);
    res.set('Cache-Control', 'no-store').json(await servicioAuditoria.listar(filtros));
  });

  router.get('/metricas', ...protegida('metricas:consultar'), async (_req, res) => {
    const metricas = await servicioMetricas.obtener();
    res.set('Cache-Control', 'no-store').json({ metricas });
  });

  return router;
};
