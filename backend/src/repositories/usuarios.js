function crearRepositorioUsuarios(db) {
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
    await db.query(
      `INSERT INTO usuarios (
         tipo_documento, numero_documento, nombre_completo, fecha_nacimiento,
         correo, contrasena_hash, rol, vinculo, activo, debe_cambiar_contrasena
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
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
  }

  return { buscarPorDocumento, existePorDocumentoOCorreo, crear };
}

module.exports = { crearRepositorioUsuarios };
