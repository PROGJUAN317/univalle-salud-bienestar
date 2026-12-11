const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');
const {
  crearCitaSchema,
  citaIdSchema,
  reprogramarCitaSchema,
  cancelarCitaSchema,
  filtrosCitasSchema,
} = require('../schemas/citas');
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

  router.get('/', ...protegida('citas:consultar'), async (req, res) => {
    const filtros = filtrosCitasSchema.parse(req.query);
    const resultado = await servicioCitas.listar(req.usuario, filtros);
    res.set('Cache-Control', 'no-store').json(resultado);
  });

  router.get('/:id', ...protegida('citas:consultar'), async (req, res) => {
    const { id } = citaIdSchema.parse(req.params);
    const cita = await servicioCitas.obtenerPorId(req.usuario, id);
    res.set('Cache-Control', 'no-store').json({ cita });
  });

  router.patch('/:id/reprogramar', ...protegida('citas:reprogramar'), async (req, res) => {
    const { id } = citaIdSchema.parse(req.params);
    const { inicio, motivo } = reprogramarCitaSchema.parse(req.body ?? {});
    const cita = await servicioCitas.reprogramar(req.usuario, {
      citaId: id,
      nuevoInicio: inicio,
      motivo,
    });
    res.set('Cache-Control', 'no-store').status(200).json({ cita });
  });

  router.post('/:id/cancelacion', ...protegida('citas:cancelar'), async (req, res) => {
    const { id } = citaIdSchema.parse(req.params);
    const { motivo } = cancelarCitaSchema.parse(req.body ?? {});
    const cita = await servicioCitas.cancelar(req.usuario, { citaId: id, motivo });
    res.set('Cache-Control', 'no-store').status(200).json({ cita });
  });

  return router;
};
