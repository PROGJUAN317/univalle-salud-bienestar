const MENSAJE_ULTIMO_ADMINISTRADOR =
  'No se puede hacer este cambio: el sistema quedaría sin administradores activos. Asigna primero otro administrador.';

const esAdministradorActivo = ({ rol, activo }) => rol === 'administrador' && activo === true;

// Función pura: recibe cómo está la persona, cómo quedaría y cuántos administradores activos
// hay ahora (contándola a ella). Solo importa si el cambio quita un administrador activo.
function conservarAdministradorActivo(actual, nuevo, administradoresActivos) {
  const pierdeUno = esAdministradorActivo(actual) && !esAdministradorActivo(nuevo);

  if (pierdeUno && administradoresActivos <= 1) {
    return { validar: false, mensaje: MENSAJE_ULTIMO_ADMINISTRADOR };
  }
  return { validar: true, mensaje: '' };
}

module.exports = { conservarAdministradorActivo, esAdministradorActivo };
