// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { ApiError } from "@/lib/api";

const cambiarContrasena = vi.hoisted(() => vi.fn());

vi.mock("@/auth/AuthContext", () => ({
  useUsuario: () => ({
    id: 1,
    nombre_completo: "Ana Pérez",
    correo: "ana@correounivalle.edu.co",
    tipo_documento: "CC",
    numero_documento: "12345678",
    rol: "paciente",
    vinculo: "estudiante",
    debe_cambiar_contrasena: false,
  }),
  useAuth: () => ({ cambiarContrasena }),
}));

import Perfil from "./Perfil";

afterEach(() => {
  cleanup();
  cambiarContrasena.mockReset();
});

function completarCambio() {
  fireEvent.change(document.querySelector('[name="contrasena_actual"]')!, {
    target: { value: "ClaveActual1" },
  });
  fireEvent.change(document.querySelector('[name="contrasena_nueva"]')!, {
    target: { value: "ClaveNueva2" },
  });
  fireEvent.change(document.querySelector('[name="confirmar_contrasena"]')!, {
    target: { value: "ClaveNueva2" },
  });
}

describe("perfil y cambio de contraseña", () => {
  it("muestra la información de sesión sin permitir editarla", () => {
    render(<Perfil />);

    const informacion = within(screen.getByRole("region", { name: "Información personal" }));
    const etiquetasEsperadas = [
      "ID de cuenta",
      "Cambio de contraseña requerido",
      "Nombre completo",
      "Correo institucional",
      "Tipo de documento",
      "Número de documento",
      "Rol",
      "Vínculo con la Universidad",
    ];
    const campos = informacion.getAllByRole("textbox");

    expect(campos).toHaveLength(8);
    expect(campos.map((campo) => campo.closest("label")?.querySelector("span")?.textContent)).toEqual(etiquetasEsperadas);
    expect(etiquetasEsperadas.map((etiqueta) => (informacion.getByLabelText(etiqueta) as HTMLInputElement).value)).toEqual([
      "1",
      "No",
      "Ana Pérez",
      "ana@correounivalle.edu.co",
      "CC",
      "12345678",
      "Usuario",
      "Estudiante",
    ]);
    expect(campos.every((campo) => campo.hasAttribute("readonly"))).toBe(true);
    expect(campos.every((campo) => !campo.hasAttribute("disabled"))).toBe(true);
  });

  it("no envía el formulario si la confirmación no coincide", () => {
    render(<Perfil />);
    completarCambio();
    fireEvent.change(document.querySelector('[name="confirmar_contrasena"]')!, {
      target: { value: "OtraClave3" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));

    expect(screen.getByText("Las contraseñas no coinciden.")).toBeTruthy();
    expect(cambiarContrasena).not.toHaveBeenCalled();
  });

  it("envía el cambio y anuncia el mensaje del servidor", async () => {
    cambiarContrasena.mockResolvedValue("Contraseña actualizada.");
    render(<Perfil />);
    completarCambio();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));

    await waitFor(() => {
      expect(cambiarContrasena).toHaveBeenCalledWith("ClaveActual1", "ClaveNueva2");
    });
    expect((await screen.findByRole("status")).textContent).toBe("Contraseña actualizada.");
  });

  it("muestra el error entregado por el servidor", async () => {
    cambiarContrasena.mockRejectedValue(new ApiError(
      400,
      "CONTRASENA_ACTUAL_INCORRECTA",
      "La contraseña actual no es correcta.",
      [{ campo: "contrasena_actual", mensaje: "Verifica tu contraseña actual." }],
    ));
    render(<Perfil />);
    completarCambio();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));

    expect(await screen.findByText("La contraseña actual no es correcta.")).toBeTruthy();
    expect(screen.getByText("Verifica tu contraseña actual.")).toBeTruthy();
  });

  it("no presenta violaciones graves de accesibilidad", async () => {
    const { container } = render(<Perfil />);
    const resultado = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });
});
