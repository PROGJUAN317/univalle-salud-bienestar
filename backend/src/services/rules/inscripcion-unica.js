function inscripcionUnica(eventos, inscripciones) {
    if (!eventos || typeof eventos !== "object" || Array.isArray(eventos) ||
        !idValido(eventos.evento_id) || !idValido(eventos.usuario_id)) {
        return { validar: false, mensaje: "Proporciona ids válidos para el evento y el usuario." };
    }

    if (!Array.isArray(inscripciones)) {
        return { validar: false, mensaje: "Las inscripciones deben ser una lista válida." };
    }

    if (inscripciones.some((inscripcion) =>
        !inscripcion || typeof inscripcion !== "object" || Array.isArray(inscripcion) ||
        !idValido(inscripcion.evento_id) || !idValido(inscripcion.usuario_id))) {
        return { validar: false, mensaje: "Corrige los ids del evento y del usuario en las inscripciones." };
    }

    const activas = inscripciones.filter((inscripcion) => inscripcion.estado !== "cancelada");

    if (activas.some((inscripcion) =>
        String(inscripcion.evento_id) === String(eventos.evento_id) &&
        String(inscripcion.usuario_id) === String(eventos.usuario_id))) {
        return { validar: false, mensaje: "Ya tienes una inscripción activa en este evento." };
    }

    return { validar: true };
}

function idValido(id) {
    return id !== null && id !== undefined && String(id).trim() !== "";
}

module.exports = { inscripcionUnica };