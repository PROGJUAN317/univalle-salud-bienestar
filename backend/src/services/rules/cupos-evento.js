function cuposEvento(eventos, inscripciones) {
    if (!eventos || typeof eventos !== "object") {
        return { validar: false, motivo: "El evento especificado no existe." };
    }

    if (!Number.isInteger(eventos.cupos) || eventos.cupos <= 0) {
        return {validar: false, motivo: "Este evento no tiene cupos disponibles."};
    }

    if (!Array.isArray(inscripciones)) {
        return {validar: false, motivo: "No se pudo validar la disponibilidad de cupos."};
    }

    const activas = inscripciones.filter((i) => i.estado !== "cancelada");

    if (activas.length >= eventos.cupos) {
         return {validar: false, motivo: "Este evento ya no tiene cupos disponibles."};
    }

    return {validar: true};
}

module.exports = { cuposEvento };