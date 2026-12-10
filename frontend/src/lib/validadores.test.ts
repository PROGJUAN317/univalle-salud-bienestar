import { describe, expect, it } from "vitest";
import { validarCambioContrasena, validarLogin, validarRegistro } from "./validadores";

const registroValido = {
  tipo_documento: "CC",
  numero_documento: "AB12",
  nombre_completo: "Ana Pérez",
  correo: "ana@correounivalle.edu.co",
  fecha_nacimiento: "2000-02-29",
  vinculo: "estudiante",
  contrasena: "Clave123",
};

describe("validadores de registro", () => {
  it("acepta datos válidos en los límites permitidos", () => {
    expect(validarRegistro(registroValido, "2026-12-06")).toEqual({});
  });

  it.each([
    ["tres caracteres", "A12", true],
    ["cuatro caracteres", "A123", false],
  ])("valida documento con %s", (_caso, numero_documento, invalido) => {
    const errores = validarRegistro({ ...registroValido, numero_documento }, "2026-12-06");
    expect(Boolean(errores.numero_documento)).toBe(invalido);
  });

  it("acepta la fecha de hoy y rechaza la de mañana", () => {
    expect(validarRegistro({ ...registroValido, fecha_nacimiento: "2026-12-06" }, "2026-12-06").fecha_nacimiento).toBeUndefined();
    expect(validarRegistro({ ...registroValido, fecha_nacimiento: "2026-12-07" }, "2026-12-06").fecha_nacimiento).toBe("La fecha de nacimiento no puede ser futura.");
  });

  it("rechaza una contraseña sin número", () => {
    expect(validarRegistro({ ...registroValido, contrasena: "SolamenteLetras" }, "2026-12-06").contrasena).toBe("La contraseña debe incluir al menos un número.");
  });
});

describe("validador de login", () => {
  it("solo exige que la contraseña no esté vacía", () => {
    expect(validarLogin({ tipo_documento: "CC", numero_documento: "A123", contrasena: "x" })).toEqual({});
    expect(validarLogin({ tipo_documento: "CC", numero_documento: "A123", contrasena: "" }).contrasena).toBe("Escribe tu contraseña.");
  });
});

describe("validador de cambio de contraseña", () => {
  const cambioValido = {
    contrasena_actual: "ClaveActual1",
    contrasena_nueva: "ClaveNueva2",
    confirmar_contrasena: "ClaveNueva2",
  };

  it("acepta una contraseña nueva válida y distinta de la actual", () => {
    expect(validarCambioContrasena(cambioValido)).toEqual({});
  });

  it("rechaza contraseña nueva igual a la actual y confirmación distinta", () => {
    expect(validarCambioContrasena({
      ...cambioValido,
      contrasena_nueva: "ClaveActual1",
      confirmar_contrasena: "OtraClave3",
    })).toEqual({
      contrasena_nueva: "La nueva contraseña debe ser diferente de la actual.",
      confirmar_contrasena: "Las contraseñas no coinciden.",
    });
  });
});