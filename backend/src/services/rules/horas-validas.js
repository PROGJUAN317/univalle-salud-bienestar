function validarHorasCitas(inicio, fin) {
    if (!inicio || !fin) {
        return { validar: false, mensaje: "Debe ingresar una hora de inicio y una hora de fin." };
    }

    const horaInicio = new Date(inicio)
    const horaFin = new Date(fin)

    if (Number.isNaN(horaInicio.getTime()) || Number.isNaN(horaFin.getTime())) {
        return { validar: false, mensaje: "Las horas ingresadas no son válidas." };
    }

    if (horaFin <= horaInicio) {
        return { validar: false, mensaje: "La hora de fin debe ser posterior a la hora de inicio." };
    }

    return { validar: true };

}

module.exports = { validarHorasCitas };