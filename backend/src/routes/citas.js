const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');
const { crearCitaSchema } = require('../schemas/citas');
const { resolverTitular } = require('../services/permisos');

module.exports = function citasRouter({
  usuariosRepository,
  config,
  logger,
  servicioCitas,
}) {
  const router = Router();
  const protegida = crearProtegida({ usuariosRepository, config, logger });

  router.post('/', ...protegida('citas:agendar'), async (req, res) => {
    const datos = crearCitaSchema.parse(req.body ?? {});
    const {
      titular_id: titularSolicitado,
      profesional_id: profesionalId,
      ...datosCita
    } = datos;
    const { titularId, origen } = resolverTitular(req.usuario, titularSolicitado);
    const cita = await servicioCitas.agendar({
      ...datosCita,
      titularId,
      ejecutorId: req.usuario.id,
      origen,
      profesionalId,
    });

    res.set('Cache-Control', 'no-store').status(201).json({ cita });
  });

  return router;
};
