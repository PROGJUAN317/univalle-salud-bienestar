function validarFranja(inicio) {
    if (inicio === null || inicio === undefined || inicio === "") {
        return { validar: false, mensaje: "Debe ingresar una fecha y hora de inicio." };
    }

    let fecha;
    if (inicio instanceof Date) {
        fecha = new Date(inicio.getTime());
        if (Number.isNaN(fecha.getTime())) {
            return { validar: false, mensaje: "La fecha y hora de inicio no es válida." };
        }
    } else if (typeof inicio === "string") {
        const formatoISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/;
        const partesISO = formatoISO.exec(inicio);
        if (!partesISO) {
            if (
                /^\d{4}-\d{2}-\d{2}T/.test(inicio)
                && !/(?:Z|[+-]\d{2}:\d{2})$/.test(inicio)
            ) {
                return {
                    validar: false,
                    mensaje: "Incluye la zona horaria en la fecha y hora, por ejemplo Z o -05:00.",
                };
            }
            return { validar: false, mensaje: "La fecha y hora de inicio no es válida." };
        }

        const anio = Number(partesISO[1]);
        const mes = Number(partesISO[2]);
        const dia = Number(partesISO[3]);
        const horaISO = Number(partesISO[4]);
        const minutosISO = Number(partesISO[5]);
        const segundosISO = partesISO[6] === undefined ? 0 : Number(partesISO[6]);

        if (mes < 1 || mes > 12 || dia < 1) {
            return {
                validar: false,
                mensaje: "La fecha de inicio no existe; verifica el día del mes y el año bisiesto.",
            };
        }

        const esBisiesto = anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
        const diasPorMes = [31, esBisiesto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        if (dia > diasPorMes[mes - 1]) {
            return {
                validar: false,
                mensaje: "La fecha de inicio no existe; verifica el día del mes y el año bisiesto.",
            };
        }

        if (
            horaISO > 23
            || minutosISO > 59
            || segundosISO > 59
        ) {
            return {
                validar: false,
                mensaje: "La hora de inicio debe estar entre 00:00:00 y 23:59:59.",
            };
        }

        fecha = new Date(inicio);
        if (Number.isNaN(fecha.getTime())) {
            return { validar: false, mensaje: "La fecha y hora de inicio no es válida." };
        }
    } else {
        return { validar: false, mensaje: "La fecha y hora de inicio no es válida." };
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
