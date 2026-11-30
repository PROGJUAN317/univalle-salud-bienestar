const { validarHorasCitas } = require('../../src/services/rules/horas-validas');

describe("validarHorasCitas",() =>{
test("cumple con la validación de horas válidas", () => {
    const inicio = "2023-06-01T10:00:00";
    const fin = "2023-06-01T11:00:00";
    const resultado = validarHorasCitas(inicio, fin);
    expect(resultado.validar).toBe(true);
    });
test("no cumple con la validación de horas válidas", () => {
    const inicio = "2023-06-01T11:00:00";
    const fin = "2023-06-01T10:00:00";
    const resultado = validarHorasCitas(inicio, fin);
    expect(resultado.validar).toBe(false);
    });
test("cumple con la validación de horas válidas con el mismo inicio y fin", () => {
    const inicio = "2023-06-01T10:00:00";
    const fin = "2023-06-01T10:00:00";
    const resultado = validarHorasCitas(inicio, fin);
    expect(resultado.validar).toBe(false);
    });
test("le hace falta el inicio", () => {
    const inicio = "";
    const fin = "2023-06-01T10:00:00";
    const resultado = validarHorasCitas(inicio, fin);
    expect(resultado.validar).toBe(false);
    });
test("fecha de inicio inválida", () => {
    const inicio = "hola";
    const fin = "2023-06-01T25:00:00";
    const resultado = validarHorasCitas(inicio, fin);
    expect(resultado.validar).toBe(false);
    });
});