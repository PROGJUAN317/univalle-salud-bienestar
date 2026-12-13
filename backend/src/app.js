const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const healthRouter = require('./routes/health');
const authRouter = require('./routes/auth');
const profesionalesRouter = require('./routes/profesionales');
const eventosRouter = require('./routes/eventos');
const consultaProfesionalesRouter = require('./routes/consulta-profesionales');
const citasRouter = require('./routes/citas');
const cronogramaRouter = require('./routes/cronograma');
const inscripcionesRouter = require('./routes/inscripciones');
const usuariosRouter = require('./routes/usuarios');
const administracionRouter = require('./routes/administracion');
const { crearRepositorioUsuarios } = require('./repositories/usuarios');
const { crearServicioProfesionales } = require('./services/profesionales');
const { crearServicioConsultaProfesionales } = require('./services/consulta-profesionales');
const { crearServicioEventos } = require('./services/eventos');
const { crearServicioInscripciones } = require('./services/inscripciones');
const { crearServicioCitas } = require('./services/citas');
const { crearServicioUsuarios } = require('./services/usuarios');
const { crearServicioAuditoria } = require('./services/auditoria');
const { crearServicioMetricas } = require('./services/metricas');
const { crearCuentaConBitacora } = require('./services/auth');
const { crearRespuestaError, notFound, errorHandler } = require('./middlewares/errors');
const { rutaSinConsulta } = require('./middlewares/ruta-sin-consulta');

const LIMITES_LOGIN_POR_DEFECTO = {
  ventanaMs: 15 * 60 * 1000,
  porIdentidad: 5,
  porIp: 30,
};

function createApp({
  db,
  config,
  logger,
  authRateLimits = {},
  frontendDistPath = path.resolve(__dirname, '../../frontend/dist'),
  usuariosRepository = crearRepositorioUsuarios(db),
  servicioProfesionales = crearServicioProfesionales({ db }),
  servicioConsultaProfesionales = crearServicioConsultaProfesionales({ db }),
  servicioEventos = crearServicioEventos({ db }),
  servicioInscripciones = crearServicioInscripciones({ pool: db }),
  servicioCitas = crearServicioCitas({ db }),
  servicioUsuarios = crearServicioUsuarios({ db }),
  servicioAuditoria = crearServicioAuditoria({ db }),
  servicioMetricas = crearServicioMetricas({ db }),
}) {
  const app = express();
  app.set('env', config.nodeEnv);
  app.set('trust proxy', config.trustProxyHops > 0 ? config.trustProxyHops : false);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          scriptSrcAttr: ["'none'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com', 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
        },
      },
    })
  );
  app.use(express.json({ limit: '100kb' }));

  app.use((req, res, next) => {
    const inicio = Date.now();
    res.on('finish', () => {
      logger.info({ method: req.method, url: rutaSinConsulta(req), status: res.statusCode, ms: Date.now() - inicio }, 'petición');
    });
    next();
  });

  // El límite es compartido por la API, salud y archivos estáticos.
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, res) => {
        res.status(429).json(
          crearRespuestaError(
            'LIMITE_DE_SOLICITUDES',
            'Has enviado demasiadas solicitudes. Intenta de nuevo más tarde.'
          )
        );
      },
    })
  );

  app.use('/api', healthRouter({ db }));
  app.use('/api/auth', authRouter({
    usuariosRepository,
    crearCuenta: crearCuentaConBitacora(db),
    config,
    rateLimits: { ...LIMITES_LOGIN_POR_DEFECTO, ...authRateLimits },
  }));
  app.use('/api/profesionales', profesionalesRouter({
    usuariosRepository,
    config,
    logger,
    servicioProfesionales,
  }));

  app.use('/api/eventos', eventosRouter({
    usuariosRepository,
    config,
    logger,
    servicioEventos,
    servicioInscripciones,
  }));

  app.use('/api', consultaProfesionalesRouter({
    usuariosRepository,
    config,
    logger,
    servicioConsultaProfesionales,
  }));

  app.use('/api/citas', citasRouter({
    usuariosRepository,
    config,
    logger,
    servicioCitas,
  }));

  app.use('/api/cronograma', cronogramaRouter({
    usuariosRepository,
    config,
    logger,
    servicioCitas,
  }));

  app.use('/api/inscripciones', inscripcionesRouter({
    usuariosRepository,
    config,
    logger,
    servicioInscripciones,
  }));

  app.use('/api/usuarios', usuariosRouter({
    usuariosRepository,
    config,
    logger,
    servicioUsuarios,
  }));

  app.use('/api', administracionRouter({
    usuariosRepository,
    config,
    logger,
    servicioAuditoria,
    servicioMetricas,
  }));

  // Aquí se registrarán las demás rutas de negocio.
  // El frontend (React + Vite) se compila a frontend/dist; en desarrollo se usa `npm run dev` en frontend/.
  app.use(express.static(frontendDistPath));
  app.use(notFound);
  app.use(errorHandler({ logger }));
  return app;
}

module.exports = { createApp };
