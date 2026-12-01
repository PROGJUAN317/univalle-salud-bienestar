function noCrucesCitas(nuevaCita, citasExistentes) {
    if (!nuevaCita || !Array.isArray(citasExistentes)) {
        return { validar: false, motivo: 'Datos inválidos.' };
    }

    const inicioNueva = new Date(`${nuevaCita.fecha}T${nuevaCita.hora}`);
    const finNueva = new Date(`${nuevaCita.fecha}T${nuevaCita.horaFin}`);

    // Se usa < y > estrictos para permitir citas pegadas (ej. 8:00-9:00 y 9:00-10:00)
    const hayCruce = citasExistentes.some((cita) => {
        if (cita.estado === "cancelada" || cita.IdProfesional !== nuevaCita.IdProfesional) {
            return false;
        }
        const inicioExistente = new Date(`${cita.fecha}T${cita.hora}`);
        const finExistente = new Date(`${cita.fecha}T${cita.horaFin}`);

        return inicioNueva < finExistente && finNueva > inicioExistente;
    });

    if (hayCruce) {
        return { validar: false, motivo: "El profesional ya tiene una cita en ese horario. Elige otro horario." };
    }

    return { validar: true };
}

module.exports = { noCrucesCitas };