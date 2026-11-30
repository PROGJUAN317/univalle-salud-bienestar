function inscripcionUnica(eventos, inscripciones) {
    
     const activas = inscripciones.filter((i) => i.estado !== "cancelada");

    if (activas.some(i => i.IdEvento === eventos.IdEvento && i.IdUsuario === eventos.IdUsuario)) {
        return {validar: false, motivo: "Ya estás inscrit@ en este evento."};
    }
    
    return {validar: true};
}

module.exports = { inscripcionUnica };