function cuposEvento(eventos, inscritosActivos) {
    if (!eventos || typeof eventos !== "object") {
        return { validar: false, motivo: "El evento especificado no existe." };
    }

    if (!Number.isInteger(eventos.cupos) || eventos.cupos <= 0) {
        return {validar: false, motivo: "Este evento no tiene cupos disponibles."};
    }

    if (!Number.isInteger(inscritosActivos) || inscritosActivos < 0) {
        return {validar: false, motivo: "El número de inscritos activos no es válido."};
    }

    if (inscritosActivos >= eventos.cupos) {
         return {validar: false, motivo: "Este evento ya no tiene cupos disponibles."};
    }

    return {validar: true};
}

module.exports = { cuposEvento };