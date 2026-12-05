function cuposEvento(eventos, inscritosActivos) {
    if (!eventos || typeof eventos !== "object" || Array.isArray(eventos)) {
        return { validar: false, mensaje: "El evento especificado no existe." };
    }

    if (!Number.isInteger(eventos.cupos) || eventos.cupos <= 0) {
        return { validar: false, mensaje: "Los cupos del evento deben ser un entero mayor que cero." };
    }

    if (!Number.isInteger(inscritosActivos) || inscritosActivos < 0) {
        return { validar: false, mensaje: "El número de inscritos activos debe ser un entero mayor o igual a cero." };
    }

    if (inscritosActivos >= eventos.cupos) {
        return { validar: false, mensaje: "Este evento ya no tiene cupos disponibles." };
    }

    return { validar: true };
}

module.exports = { cuposEvento };