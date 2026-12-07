class ConflictoDeHorario extends Error {
  constructor(cause) {
    super('El profesional ya tiene una cita en ese horario. Elige otro horario.');
    this.name = 'ConflictoDeHorario';
    this.codigo = 'CONFLICTO_HORARIO';
    this.cause = cause;
  }
}

module.exports = { ConflictoDeHorario };
