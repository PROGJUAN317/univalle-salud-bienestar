const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');
const { listarInscripcionesSchema, inscripcionIdSchema } = require('../schemas/inscripciones');

// Las rutas no llevan lógica de negocio: validan la entrada, llaman al servicio y responden.
// Qué inscripciones puede ver cada rol lo decide el servicio.
module.exports = function inscripcionesRouter({ usuariosRepository, config, logger, servicioInscripciones }) {
  const router = Router();
  const protegida = crearProtegida({ usuariosRepository, config, logger });

  router.get('/', ...protegida('inscripciones:consultar'), async (req, res) => {
    const filtros = listarInscripcionesSchema.parse(req.query);
    const inscripciones = await servicioInscripciones.listarInscripciones({ solicitante: req.usuario, filtros });
    res.set('Cache-Control', 'no-store').json({ inscripciones });
  });

  // Cancela sin borrar la fila. Quién puede cancelar cuál (propias o administrador; 404 si
  // es ajena) lo decide el servicio. Responde 200 con la inscripción ya cancelada.
  router.delete('/:id', ...protegida('inscripciones:cancelar'), async (req, res) => {
    const { id } = inscripcionIdSchema.parse(req.params);
    const inscripcion = await servicioInscripciones.cancelarInscripcion({ inscripcionId: id, solicitante: req.usuario });
    res.set('Cache-Control', 'no-store').json({ inscripcion });
  });

  return router;
};
