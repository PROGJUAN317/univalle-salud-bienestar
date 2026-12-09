import { describe, expect, it } from "vitest";
import { nav } from "./nav";

describe("navegación S5", () => {
  it("incluye perfil e inscripciones en los tres roles", () => {
    for (const role of ["paciente", "profesional", "administrador"] as const) {
      const ids = nav[role].map(({ id }) => id);
      expect(ids).toContain("perfil");
      expect(ids).toContain("inscripciones");
    }
  });

  it("reserva usuarios y bitácora al menú administrativo", () => {
    expect(nav.administrador.map(({ id }) => id)).toContain("usuarios");
    expect(nav.administrador.map(({ id }) => id)).toContain("bitacora");
    expect(nav.paciente.map(({ id }) => id)).not.toContain("usuarios");
    expect(nav.profesional.map(({ id }) => id)).not.toContain("bitacora");
  });
});
