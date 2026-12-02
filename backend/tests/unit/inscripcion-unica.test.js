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
            { evento_id: 1, usuario_id: 1, estado: "activa" },
            { evento_id: 2, usuario_id: 1, estado: "activa" }
        ];
        const resultado = inscripcionUnica(eventos, inscripciones);
        expect(resultado.validar).toBe(false);
        expect(resultado.motivo).toBe("Ya tienes una inscripción activa en este evento.");
    });

});
