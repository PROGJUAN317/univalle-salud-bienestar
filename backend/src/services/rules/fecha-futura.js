function validarFuturo(inicio, ahora) {
  const inicioMs = new Date(inicio).getTime();
  const ahoraMs = new Date(ahora).getTime();

  if (!Number.isFinite(inicioMs) || !Number.isFinite(ahoraMs) || inicioMs <= ahoraMs) {
    return {
      validar: false,
      mensaje: 'La fecha y hora de inicio debe ser posterior al momento actual.',
    };
  }

  return { validar: true };
}

module.exports = { validarFuturo };
