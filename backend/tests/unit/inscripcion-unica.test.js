const { inscripcionUnica } = require('../../src/services/rules/inscripcion-unica');


describe("inscripcionUnica", () => {
    test("cumple con la validación cuando no hay inscripciones activas para el mismo evento y usuario", () => {
        const eventos = { IdEvento: 1, IdUsuario: 1 };
        const inscripciones = [
            { IdEvento: 2, IdUsuario: 1, estado: "activa" },
            { IdEvento: 1, IdUsuario: 2, estado: "activa" }
        ];
        const resultado = inscripcionUnica(eventos, inscripciones);
        expect(resultado.validar).toBe(true);
    });
    test("no cumple con la validación cuando hay una inscripción activa para el mismo evento y usuario", () => {
        const eventos = { IdEvento: 1, IdUsuario: 1 };
        const inscripciones = [
            { IdEvento: 1, IdUsuario: 1, estado: "activa" },
            { IdEvento: 2, IdUsuario: 1, estado: "activa" }
        ];
        const resultado = inscripcionUnica(eventos, inscripciones);
        expect(resultado.validar).toBe(false);
        expect(resultado.motivo).toBe("Ya estás inscrit@ en este evento.");
    });

});
