const { inscripcionUnica } = require('../../src/services/rules/inscripcion-unica');


describe("inscripcionUnica", () => {
    test("cumple con la validación cuando no hay inscripciones activas para el mismo evento y usuario", () => {
        const eventos = { evento_id: 1, usuario_id: 1 };
        const inscripciones = [
            { evento_id: 2, usuario_id: 1, estado: "activa" },
            { evento_id: 1, usuario_id: 2, estado: "activa" }
        ];
        const resultado = inscripcionUnica(eventos, inscripciones);
        expect(resultado.validar).toBe(true);
    });
    test("no cumple con la validación cuando hay una inscripción activa para el mismo evento y usuario", () => {
        const eventos = { evento_id: 1, usuario_id: 1 };
        const inscripciones = [
            { evento_id: "1", usuario_id: "1", estado: "activa" },
            { evento_id: 2, usuario_id: 1, estado: "activa" }
        ];
        const resultado = inscripcionUnica(eventos, inscripciones);
        expect(resultado.validar).toBe(false);
        expect(resultado.mensaje).toBe("Ya tienes una inscripción activa en este evento.");
    });

    test("acepta reinscribirse cuando la inscripción anterior está cancelada", () => {
        const eventos = { evento_id: 1, usuario_id: 1 };
        const inscripciones = [
            { evento_id: "1", usuario_id: "1", estado: "cancelada" }
        ];

        expect(inscripcionUnica(eventos, inscripciones).validar).toBe(true);
    });

    test("rechaza datos inválidos sin lanzar error", () => {
        expect(inscripcionUnica({ evento_id: 1, usuario_id: 1 }, null).validar).toBe(false);
        expect(inscripcionUnica({ evento_id: null, usuario_id: 1 }, []).validar).toBe(false);
        expect(inscripcionUnica({ evento_id: 1, usuario_id: 1 }, [{ evento_id: 1, usuario_id: null }]).validar).toBe(false);
    });
});
