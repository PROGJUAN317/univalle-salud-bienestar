const { noCrucesCitas } = require('../../src/services/rules/no-cruces-citas');

describe("noCrucesCitas", () => {
    test("rechaza si el profesional ya tiene una cita activa que se cruza", () => {
        const citasExistentes = [
            { id: 5, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" }
        ];
        const nuevaCita = { id: 6, profesional_id: 1, inicio: "2026-11-30T08:30:00Z", fin: "2026-11-30T09:30:00Z", estado: "activa" };

        const resultado = noCrucesCitas(nuevaCita, citasExistentes);
        expect(resultado.validar).toBe(false);
        expect(resultado.mensaje).toBe("El profesional ya tiene una cita en ese horario. Elige otro horario.");
    });

    test("acepta una cita que empieza justo cuando termina la anterior", () => {
        const citasExistentes = [
            { id: 5, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" }
        ];
        const nuevaCita = { id: 6, profesional_id: 1, inicio: "2026-11-30T09:00:00Z", fin: "2026-11-30T10:00:00Z", estado: "activa" };

        const resultado = noCrucesCitas(nuevaCita, citasExistentes);
        expect(resultado.validar).toBe(true);
    });

    test("Válido: acepta el horario si la cita anterior fue cancelada", () => {
        const citasExistentes = [
            { id: 5, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "cancelada" }
        ];
        const nuevaCita = { id: 6, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" };

        const resultado = noCrucesCitas(nuevaCita, citasExistentes);
        expect(resultado.validar).toBe(true);
    });

    test("Válido: acepta el mismo horario si es con otro profesional", () => {
        const citasExistentes = [
            { id: 5, profesional_id: 2, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" }
        ];
        const nuevaCita = { id: 6, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" };

        const resultado = noCrucesCitas(nuevaCita, citasExistentes);
        expect(resultado.validar).toBe(true);
    });

    test("rechaza una franja idéntica para el mismo profesional", () => {
        const citasExistentes = [
            { id: 5, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" }
        ];
        const nuevaCita = { id: 6, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" };

        expect(noCrucesCitas(nuevaCita, citasExistentes).validar).toBe(false);
    });

    test("rechaza inicio o fin inválidos con un mensaje de corrección", () => {
        const citasExistentes = [];
        const nuevaCita = { id: 6, profesional_id: 1, inicio: "fecha-invalida", fin: "2026-11-30T09:00:00Z", estado: "activa" };
        const resultado = noCrucesCitas(nuevaCita, citasExistentes);

        expect(resultado.validar).toBe(false);
        expect(resultado.mensaje).toContain("Corrige");
    });

    test("rechaza un fin inválido", () => {
        const nuevaCita = { id: 6, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "fecha-invalida", estado: "activa" };
        const resultado = noCrucesCitas(nuevaCita, []);

        expect(resultado.validar).toBe(false);
        expect(resultado.mensaje).toContain("Corrige");
    });

    test("acepta reprogramar a la misma hora excluyendo la propia cita", () => {
        const citasExistentes = [
            { id: "5", profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" }
        ];
        const nuevaCita = { id: 5, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" };

        expect(noCrucesCitas(nuevaCita, citasExistentes, { excluirCitaId: 5 }).validar).toBe(true);
    });

    test("rechaza reprogramar a una hora ocupada por otra cita", () => {
        const citasExistentes = [
            { id: 5, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" },
            { id: 7, profesional_id: 1, inicio: "2026-11-30T10:00:00Z", fin: "2026-11-30T11:00:00Z", estado: "activa" }
        ];
        const nuevaCita = { id: 5, profesional_id: 1, inicio: "2026-11-30T10:00:00Z", fin: "2026-11-30T11:00:00Z", estado: "activa" };

        expect(noCrucesCitas(nuevaCita, citasExistentes, { excluirCitaId: 5 }).validar).toBe(false);
    });

    test("rechaza fechas inválidas en una cita activa del mismo profesional", () => {
        const citasExistentes = [
            { id: 5, profesional_id: 1, inicio: "fecha-invalida", fin: "2026-11-30T09:00:00Z", estado: "activa" }
        ];
        const nuevaCita = { id: 6, profesional_id: 1, inicio: "2026-11-30T08:00:00Z", fin: "2026-11-30T09:00:00Z", estado: "activa" };
        const resultado = noCrucesCitas(nuevaCita, citasExistentes);

        expect(resultado.validar).toBe(false);
        expect(resultado.mensaje).toContain("Corrige");
    });
});
