import { describe, expect, it } from "vitest";
import { nav } from "./nav";

describe("navegación S5", () => {
  it.each([
    ["paciente", [
      ["inicio", "Inicio"],
      ["agendar", "Agendar cita"],
      ["citas", "Mis citas"],
      ["eventos", "Eventos"],
      ["inscripciones", "Mis inscripciones"],
      ["perfil", "Perfil"],
    ]],
    ["profesional", [
      ["inicio", "Inicio"],
      ["cronograma", "Cronograma"],
      ["agendar", "Agendar cita"],
      ["citas", "Mis citas"],
      ["eventos", "Eventos"],
      ["inscripciones", "Mis inscripciones"],
      ["perfil", "Perfil"],
    ]],
    ["administrador", [
      ["panel", "Panel"],
      ["representacion", "Agendar por alguien"],
      ["citas", "Citas"],
      ["profesionales", "Profesionales"],
      ["admin-eventos", "Eventos"],
      ["inscripciones", "Mis inscripciones"],
      ["usuarios", "Usuarios"],
      ["bitacora", "Bitácora"],
      ["perfil", "Perfil"],
    ]],
  ] as const)(
    "ofrece solo las opciones configuradas para %s",
    (role, opcionesEsperadas) => {
      expect(nav[role].map(({ id, label }) => [id, label])).toEqual(opcionesEsperadas);
    },
  );

  it("incluye perfil e inscripciones en los tres roles", () => {
    for (const role of ["paciente", "profesional", "administrador"] as const) {
      const ids = nav[role].map(({ id }) => id);
      expect(ids).toContain("perfil");
      expect(ids).toContain("inscripciones");
    }
  });

  it("incluye Mis citas para el rol profesional", () => {
    expect(nav.profesional).toContainEqual({ id: "citas", label: "Mis citas", icon: "clock" });
  });

  it("reserva usuarios y bitácora al menú administrativo", () => {
    expect(nav.administrador.map(({ id }) => id)).toContain("usuarios");
    expect(nav.administrador.map(({ id }) => id)).toContain("bitacora");
    expect(nav.paciente.map(({ id }) => id)).not.toContain("usuarios");
    expect(nav.profesional.map(({ id }) => id)).not.toContain("bitacora");
  });
});
