const { cuposEvento } = require('../../src/services/rules/cupos-evento');

describe("cuposEvento", () => {
    test("cumple con la validación cuando hay cupos disponibles", () => {
        const evento = { cupos: 10 };
        const inscripciones = [
            { estado: "activa" },
            { estado: "activa" },
            { estado: "cancelada" }
        ];
        const resultado = cuposEvento(evento, inscripciones);
        expect(resultado.validar).toBe(true);
    });

    test("no cumple cuando las inscripciones activas igualan o superan los cupos", () => {
        const evento = { cupos: 2 };
        const inscripciones = [
            { estado: "activa" },
            { estado: "activa" }
        ];
        const resultado = cuposEvento(evento, inscripciones);
        expect(resultado.validar).toBe(false);
        expect(resultado.motivo).toBe("Este evento ya no tiene cupos disponibles.");
    });

    test("falla si el evento no existe o es null", () => {
        const resultado = cuposEvento(null, []);
        expect(resultado.validar).toBe(false);
        expect(resultado.motivo).toBeDefined();
    });

    test("falla si los cupos del evento no son un entero positivo", () => {
        const eventoCero = { cupos: 0 };
        const eventoTexto = { cupos: "10" };
        
        expect(cuposEvento(eventoCero, []).validar).toBe(false);
        expect(cuposEvento(eventoTexto, []).validar).toBe(false);
    });

    test("falla si inscripciones no es un arreglo", () => {
        const evento = { cupos: 5 };
        const resultado = cuposEvento(evento, "no-es-array");
        expect(resultado.validar).toBe(false);
        expect(resultado.motivo).toBeDefined();
    });
});
