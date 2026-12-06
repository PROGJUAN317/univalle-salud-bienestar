const { cuposEvento } = require('../../src/services/rules/cupos-evento');

describe("cuposEvento", () => {
    test("cumple con la validación cuando hay cupos disponibles", () => {
        const evento = { cupos: 10 };
        const inscritosActivos = 5;
        const resultado = cuposEvento(evento, inscritosActivos);
        expect(resultado.validar).toBe(true);
    });

    test("no cumple cuando las inscripciones activas igualan o superan los cupos", () => {
        const evento = { cupos: 2 };
        const inscritosActivos = 2;
        const resultado = cuposEvento(evento, inscritosActivos);
        expect(resultado.validar).toBe(false);
        expect(resultado.mensaje).toBe("Este evento ya no tiene cupos disponibles.");
    });

    test("falla si el evento no existe o es null", () => {
        const resultado = cuposEvento(null, []);
        expect(resultado.validar).toBe(false);
        expect(resultado.mensaje).toBeDefined();
    });

    test("falla si los cupos del evento no son un entero positivo", () => {
        const eventoCero = { cupos: 0 };
        const eventoTexto = { cupos: "10" };
        
        expect(cuposEvento(eventoCero, 0).validar).toBe(false);
        expect(cuposEvento(eventoTexto, 0).validar).toBe(false);
    });

    test.each([
        [19, true],
        [20, false],
        [21, false],
        [-1, false],
        ["19", false]
    ])("con 20 cupos y %p inscritos activos, validar es %p", (inscritosActivos, esperado) => {
        const resultado = cuposEvento({ cupos: 20 }, inscritosActivos);
        expect(resultado.validar).toBe(esperado);
    });

    test("falla si cupos no es un entero positivo", () => {
        const resultado = cuposEvento({ cupos: 20.5 }, 0);
        expect(resultado.validar).toBe(false);
        expect(resultado.mensaje).toContain("entero mayor que cero");
    });

    test("falla si el conteo de inscritos activos no es un entero no negativo", () => {
        const resultado = cuposEvento({ cupos: 20 }, -1);
        expect(resultado.validar).toBe(false);
        expect(resultado.mensaje).toContain("entero mayor o igual a cero");
    });
});
