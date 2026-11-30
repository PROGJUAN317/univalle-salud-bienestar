function validarHorasCitas (inicio, fin) {
    if (fin <= inicio) {
        return {validar: false, motivo: "La hora de fin debe ser posterior a la hora de inicio."}
    }
    if (!inicio || !fin) {
        return {validar: false, motivo: "Debe ingresar una hora de inicio y una hora de fin."}
    }
    const horaInicio = new Date(inicio)
    const horaFin = new Date(fin)

    if (Number.isNaN(horaInicio.getTime()) || Number.isNaN(horaFin.getTime())) {
        return {validar: false, motivo: "Las horas ingresadas no son válidas."}
    }

    return {validar: true}

}

module.exports = { validarHorasCitas };