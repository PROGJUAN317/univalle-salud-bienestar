function validarFranja(inicio) {
    if (inicio === null || inicio === undefined || inicio === "") {
        return { validar: false, mensaje: "Debe ingresar una fecha y hora de inicio." };
    }

    const tieneZonaExplicita = typeof inicio === "string"
        && /(?:Z|[+-]\d{2}:\d{2})$/i.test(inicio);
    if (
        typeof inicio === "string"
        && /^\d{4}-\d{2}-\d{2}T/.test(inicio)
        && !tieneZonaExplicita
    ) {
        return {
            validar: false,
            mensaje: "Incluye la zona horaria en la fecha y hora, por ejemplo Z o -05:00.",
        };
    }

    const fecha = new Date(inicio);
    if (Number.isNaN(fecha.getTime())) {
        return { validar: false, mensaje: "La fecha y hora de inicio no es válida." };
    }

    if (typeof inicio === "string" && !tieneZonaExplicita) {
        return {
            validar: false,
            mensaje: "Incluye la zona horaria en la fecha y hora, por ejemplo Z o -05:00.",
        };
    }

    const partes = new Map(
        new Intl.DateTimeFormat("en-US", {
            timeZone: "America/Bogota",
            weekday: "long",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
        })
            .formatToParts(fecha)
            .map(({ type, value }) => [type, value])
    );
    const diaSemana = partes.get("weekday");
    const hora = Number(partes.get("hour"));
    const minutos = Number(partes.get("minute"));
    const segundos = Number(partes.get("second"));

    if (diaSemana === "Sunday") {
        return { validar: false, mensaje: "Las citas solo se pueden programar de lunes a sábado." };
    }

    if (minutos !== 0 || segundos !== 0 || fecha.getTime() % 1000 !== 0) {
        return {
            validar: false,
            mensaje: "La hora de inicio debe estar en punto, sin minutos, segundos ni milisegundos.",
        };
    }

    if (hora < 10) {
        return { validar: false, mensaje: "La hora de inicio debe ser a las 10:00 o después, hora de Bogotá." };
    }

    if (hora > 19) {
        return { validar: false, mensaje: "La hora de inicio debe ser a las 19:00 o antes, hora de Bogotá." };
    }

    return { validar: true };
}

function calcularFin(inicio) {
    const fecha = new Date(inicio);
    return new Date(fecha.getTime() + 60 * 60 * 1000);
}

module.exports = { validarFranja, calcularFin };
