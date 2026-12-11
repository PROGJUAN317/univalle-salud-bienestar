const { Router } = require('express');
const { z } = require('zod');
const { crearProtegida } = require('../middlewares/protegida');
const { ESPECIALIDADES } = require('../services/consulta-profesionales');

const especialidadSchema = z.enum(ESPECIALIDADES).optional();
const parametrosListaSchema = z.object({ especialidad: especialidadSchema });
const idSchema = z.object({
  id: z.string().regex(/^[1-9]\d*$/, 'El identificador del profesional no es válido.'),
});
const fechaSchema = z.string().refine((valor) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}, 'La fecha debe existir y usar el formato AAAA-MM-DD.');
const disponibilidadSchema = z.object({ fecha: fechaSchema });

module.exports = function consultaProfesionalesRouter({
  usuariosRepository,
  config,
  logger,
  servicioConsultaProfesionales,
}) {
  const router = Router();
  const protegida = crearProtegida({ usuariosRepository, config, logger });

  router.get('/especialidades', ...protegida('profesionales:consultar'), (_req, res) => {
    res.set('Cache-Control', 'no-store').json({
      especialidades: servicioConsultaProfesionales.listarEspecialidades(),
    });
  });

  router.get('/profesionales', ...protegida('profesionales:consultar'), async (req, res) => {
    const { especialidad } = parametrosListaSchema.parse(req.query);
    const profesionales = await servicioConsultaProfesionales.listarProfesionales(especialidad);
    res.set('Cache-Control', 'no-store').json({ profesionales });
  });

  router.get(
    '/profesionales/:id/disponibilidad',
    ...protegida('profesionales:consultar'),
    async (req, res) => {
      const { id } = idSchema.parse(req.params);
      const { fecha } = disponibilidadSchema.parse(req.query);
      const disponibilidad = await servicioConsultaProfesionales.horariosLibres(id, fecha);
      res.set('Cache-Control', 'no-store').json(disponibilidad);
    }
  );

  return router;
};
