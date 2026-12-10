// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { Field } from "./ui";

afterEach(cleanup);

describe("ayuda y error accesibles en Field", () => {
  it("enlaza el texto de ayuda y conserva descripciones existentes", () => {
    render(
      <Field label="Correo" help="Usa tu correo institucional.">
        <input type="email" aria-describedby="ayuda-extra" />
      </Field>,
    );

    const campo = screen.getByRole("textbox");
    const ayuda = screen.getByText("Usa tu correo institucional.");
    const referencias =
      campo.getAttribute("aria-describedby")?.split(" ") ?? [];

    expect(referencias).toContain("ayuda-extra");
    expect(referencias).toContain(ayuda.id);
    expect(campo.hasAttribute("aria-invalid")).toBe(false);
  });

  it("enlaza el error y marca el campo como inválido", () => {
    render(
      <Field label="Correo" help="Usa tu correo institucional." error="Correo inválido.">
        <input type="email" />
      </Field>,
    );

    const campo = screen.getByRole("textbox");
    const error = screen.getByRole("alert");
    const referencias =
      campo.getAttribute("aria-describedby")?.split(" ") ?? [];

    expect(referencias).toContain(error.id);
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByText("Usa tu correo institucional.")).toBeNull();
  });
});