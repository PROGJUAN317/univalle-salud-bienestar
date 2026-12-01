const { Router } = require('express');

// Indicador de disponibilidad: responde 200 si el servicio y la base de datos funcionan.
module.exports = function healthRouter({ db }) {
  const router = Router();
  router.get('/salud', async (_req, res) => {
    let dbUp;
    try {
      await db.query('SELECT 1');
      dbUp = true;
    } catch {
      dbUp = false;
    }
    res.status(dbUp ? 200 : 503).json({
      estado: dbUp ? 'disponible' : 'degradado',
      base_de_datos: dbUp ? 'conectada' : 'no_disponible',
    });
  });
  return router;
};
