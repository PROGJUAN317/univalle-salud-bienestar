function noCrucesCitas(nuevaCita, citasExistentes, opciones = {}) {
    if (!nuevaCita || !Array.isArray(citasExistentes)) {
        return { validar: false, mensaje: "Proporciona una cita y una lista de citas existentes válidas." };
    }

    if (nuevaCita.profesional_id === null || nuevaCita.profesional_id === undefined) {
        return { validar: false, mensaje: "La cita debe incluir el id del profesional." };
    }

    if (!esInstanteValido(nuevaCita.inicio) || !esInstanteValido(nuevaCita.fin)) {
        return { validar: false, mensaje: "Corrige la fecha y hora de inicio y fin de la cita." };
    }

    const inicioNuevo = new Date(nuevaCita.inicio);
    const finNuevo = new Date(nuevaCita.fin);
    const excluirCitaId = opciones && opciones.excluirCitaId;

    for (const cita of citasExistentes) {
        if (!cita || typeof cita !== "object") {
            return { validar: false, mensaje: "Corrige la lista de citas existentes: cada cita debe ser válida." };
        }

        if (cita.id !== null && cita.id !== undefined &&
            excluirCitaId !== null && excluirCitaId !== undefined &&
            String(cita.id) === String(excluirCitaId)) {
            continue;
        }

        if (cita.estado === "cancelada" || String(cita.profesional_id) !== String(nuevaCita.profesional_id)) {
            continue;
        }

        if (!esInstanteValido(cita.inicio) || !esInstanteValido(cita.fin)) {
            return { validar: false, mensaje: "Corrige las fechas y horas de inicio y fin de las citas existentes." };
        }

        const inicioExistente = new Date(cita.inicio);
        const finExistente = new Date(cita.fin);
        if (inicioNuevo < finExistente && finNuevo > inicioExistente) {
            return { validar: false, mensaje: "El profesional ya tiene una cita en ese horario. Elige otro horario." };
        }
    }

    return { validar: true };
}

function esInstanteValido(valor) {
    return typeof valor === "string" && valor.trim() !== "" && !Number.isNaN(new Date(valor).getTime());
}

module.exports = { noCrucesCitas };
