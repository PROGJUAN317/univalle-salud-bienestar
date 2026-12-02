function inscripcionUnica(eventos, inscripciones) {
    
     const activas = inscripciones.filter((i) => i.estado !== "cancelada");

    if (activas.some(i => String(i.evento_id) === String(eventos.evento_id) && String(i.usuario_id) === String(eventos.usuario_id))) {
        return {validar: false, motivo: "Ya tienes una inscripción activa en este evento."};
    }
    
    return {validar: true};
}

module.exports = { inscripcionUnica };