const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');
const { crearProfesionalSchema } = require('../schemas/profesionales');

module.exports = function profesionalesRouter({
  usuariosRepository,
  config,
  logger,
  servicioProfesionales,
}) {
  const router = Router();
  const protegida = crearProtegida({ usuariosRepository, config, logger });

  router.post(
    '/',
    ...protegida('profesionales:gestionar'),
    async (req, res) => {
      const datos = crearProfesionalSchema.parse(req.body);
      const resultado = await servicioProfesionales.crearProfesional(datos, req.usuario.id);

      res.set('Cache-Control', 'no-store').status(201).json(resultado);
    }
  );

  return router;
};
