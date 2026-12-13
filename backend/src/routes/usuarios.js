const { Router } = require('express');
const { crearProtegida } = require('../middlewares/protegida');
const {
  usuarioIdSchema,
  buscarUsuariosSchema,
  cambiarRolSchema,
  cambiarEstadoSchema,
} = require('../schemas/usuarios');

// Solo administradores. Las respuestas llevan datos personales: no se guardan en caché.
module.exports = function usuariosRouter({ usuariosRepository, config, logger, servicioUsuarios }) {
  const router = Router();
  const protegida = crearProtegida({ usuariosRepository, config, logger });

  router.get('/', ...protegida('usuarios:buscar'), async (req, res) => {
    const { documento } = buscarUsuariosSchema.parse(req.query);
    const usuarios = await servicioUsuarios.buscarPorDocumento(documento);
    res.set('Cache-Control', 'no-store').json({ usuarios });
  });

  router.patch('/:id/rol', ...protegida('usuarios:gestionar'), async (req, res) => {
    const { id } = usuarioIdSchema.parse(req.params);
    const { rol } = cambiarRolSchema.parse(req.body ?? {});
    const usuario = await servicioUsuarios.cambiarRol(id, rol, req.usuario.id);
    res.set('Cache-Control', 'no-store').json({ usuario });
  });

  router.patch('/:id/estado', ...protegida('usuarios:gestionar'), async (req, res) => {
    const { id } = usuarioIdSchema.parse(req.params);
    const { activo } = cambiarEstadoSchema.parse(req.body ?? {});
    const usuario = await servicioUsuarios.cambiarEstado(id, activo, req.usuario.id);
    res.set('Cache-Control', 'no-store').json({ usuario });
  });

  return router;
};
