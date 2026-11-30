const { noCrucesCitas } = require('../../src/services/rules/no-cruces-citas');

describe("noCrucesCitas", () => {
    test("Rechazo: rechaza si el profesional ya tiene una cita activa que se cruza", () => {
        const citasExistentes = [
            { IdProfesional: 1, fecha: "2026-11-30", hora: "08:00", horaFin: "09:00", estado: "activa" }
        ];
        const nuevaCita = { IdProfesional: 1, fecha: "2026-11-30", hora: "08:30", horaFin: "09:30" };

        const resultado = noCrucesCitas(nuevaCita, citasExistentes);
        expect(resultado.validar).toBe(false);
        expect(resultado.motivo).toBe("El profesional ya tiene una cita en ese horario. Elige otro horario.");
    });

    test("Límite: acepta una cita que empieza justo cuando termina la anterior", () => {
        const citasExistentes = [
            { IdProfesional: 1, fecha: "2026-11-30", hora: "08:00", horaFin: "09:00", estado: "activa" }
        ];
        const nuevaCita = { IdProfesional: 1, fecha: "2026-11-30", hora: "09:00", horaFin: "10:00" };

        const resultado = noCrucesCitas(nuevaCita, citasExistentes);
        expect(resultado.validar).toBe(true);
    });

    test("Válido: acepta el horario si la cita anterior fue cancelada", () => {
        const citasExistentes = [
            { IdProfesional: 1, fecha: "2026-11-30", hora: "08:00", horaFin: "09:00", estado: "cancelada" }
        ];
        const nuevaCita = { IdProfesional: 1, fecha: "2026-11-30", hora: "08:00", horaFin: "09:00" };

        const resultado = noCrucesCitas(nuevaCita, citasExistentes);
        expect(resultado.validar).toBe(true);
    });

    test("Válido: acepta el mismo horario si es con otro profesional", () => {
        const citasExistentes = [
            { IdProfesional: 2, fecha: "2026-11-30", hora: "08:00", horaFin: "09:00", estado: "activa" }
        ];
        const nuevaCita = { IdProfesional: 1, fecha: "2026-11-30", hora: "08:00", horaFin: "09:00" };

        const resultado = noCrucesCitas(nuevaCita, citasExistentes);
        expect(resultado.validar).toBe(true);
    });
});
