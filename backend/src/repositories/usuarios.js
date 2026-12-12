function crearRepositorioUsuarios(db) {
  async function bloquearCreacionPrimerAdmin() {
    await db.query(
      `SELECT pg_advisory_xact_lock(
         hashtextextended('univalle-salud-bienestar:crear-primer-admin', 0)
       )`
    );
  }

  async function existeAdministrador() {
    const { rows } = await db.query(
      `SELECT EXISTS (
         SELECT 1 FROM usuarios
         WHERE rol = 'administrador'
       ) AS existe`
    );
    return rows[0].existe;
  }

  async function buscarUsuarioAutenticadoPorId(id) {
    const { rows } = await db.query(
      `SELECT id, nombre_completo, correo, tipo_documento, numero_documento,
              rol, vinculo, debe_cambiar_contrasena, activo
       FROM usuarios
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  }

  async function buscarPorDocumento({ tipo_documento, numero_documento }) {
    const { rows } = await db.query(
      `SELECT id, contrasena_hash, activo
       FROM usuarios
       WHERE tipo_documento = $1 AND numero_documento = $2
       LIMIT 1`,
      [tipo_documento, numero_documento]
    );
    return rows[0] || null;
  }

  async function buscarHashContrasenaPorId(id) {
    const { rows } = await db.query(
      `SELECT contrasena_hash
       FROM usuarios
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  }

  async function actualizarContrasena({ id, contrasena_hash }) {
    const { rows } = await db.query(
      `UPDATE usuarios
       SET contrasena_hash = $1,
           debe_cambiar_contrasena = FALSE
       WHERE id = $2
       RETURNING id`,
      [contrasena_hash, id]
    );
    return rows[0] || null;
  }

  async function existePorDocumentoOCorreo({ tipo_documento, numero_documento, correo }) {
    const { rows } = await db.query(
      `SELECT
         EXISTS (
           SELECT 1 FROM usuarios
           WHERE tipo_documento = $1 AND numero_documento = $2
         )
         OR EXISTS (
           SELECT 1 FROM usuarios
           WHERE lower(correo) = lower($3)
         ) AS existe`,
      [tipo_documento, numero_documento, correo]
    );
    return rows[0].existe;
  }

  async function crear(usuario) {
    const { rows } = await db.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo, activo, debe_cambiar_contrasena
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        usuario.tipo_documento,
        usuario.numero_documento,
        usuario.nombre_completo,
        usuario.fecha_nacimiento,
        usuario.correo,
        usuario.contrasena_hash,
        usuario.rol,
        usuario.vinculo,
        usuario.activo,
        usuario.debe_cambiar_contrasena,
      ]
    );
    return rows[0];
  }

  // Coincidencia exacta. El mismo número puede existir con varios tipos de documento.
  async function buscarPorNumeroDocumento(numeroDocumento) {
    const { rows } = await db.query(
      `SELECT id, nombre_completo, tipo_documento, numero_documento
       FROM usuarios
       WHERE numero_documento = $1
       ORDER BY nombre_completo, id
       LIMIT 10`,
      [numeroDocumento]
    );
    return rows;
  }

  // Debe llamarse dentro de una transacción. ORDER BY hace que todas bloqueen en el mismo
  // orden; sin él, dos cambios simultáneos podrían esperarse mutuamente (deadlock).
  async function bloquearConAdministradoresActivos(id) {
    const { rows } = await db.query(
      `SELECT id, rol, activo
       FROM usuarios
       WHERE id = $1 OR (rol = 'administrador' AND activo)
       ORDER BY id
       FOR UPDATE`,
      [id]
    );
    return rows;
  }

  async function actualizarRolYEstado({ id, rol, activo }) {
    const { rows } = await db.query(
      `UPDATE usuarios
       SET rol = $2, activo = $3
       WHERE id = $1
       RETURNING id, nombre_completo, rol, activo`,
      [id, rol, activo]
    );
    return rows[0] || null;
  }

  return {
    buscarPorNumeroDocumento,
    bloquearConAdministradoresActivos,
    actualizarRolYEstado,
    bloquearCreacionPrimerAdmin,
    existeAdministrador,
    buscarUsuarioAutenticadoPorId,
    buscarPorDocumento,
    buscarHashContrasenaPorId,
    actualizarContrasena,
    existePorDocumentoOCorreo,
    crear,
  };
}

module.exports = { crearRepositorioUsuarios };
