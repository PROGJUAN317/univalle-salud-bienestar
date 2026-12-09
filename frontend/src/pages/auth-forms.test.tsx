// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { ApiError } from "@/lib/api";

const { iniciarSesion, registrar } = vi.hoisted(() => ({
  iniciarSesion: vi.fn(),
  registrar: vi.fn(),
}));

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ iniciarSesion, registrar }),
}));

import Login from "./Login";
import Register from "./Register";

afterEach(cleanup);

async function esperarSinViolacionesGraves(container: HTMLElement) {
  const resultado = await axe(container, { rules: { "color-contrast": { enabled: false } } });
  const violacionesGraves = resultado.violations.filter(
    ({ impact }) => impact === "serious" || impact === "critical",
  );
  expect(violacionesGraves).toEqual([]);
}

beforeEach(() => {
  vi.clearAllMocks();
  registrar.mockResolvedValue("Registro creado.");
});

describe("formularios de autenticación", () => {
  it("muestra el mensaje 409 sin inferir qué dato coincide", async () => {
    const mensaje = "No fue posible crear la cuenta con esos datos.";
    registrar.mockRejectedValue(new ApiError(409, "CONFLICTO", mensaje));
    render(<Register onBack={vi.fn()} onDone={vi.fn()} />);

    fireEvent.change(screen.getByPlaceholderText("Ej. 1110456789"), { target: { value: "12345678" } });
    fireEvent.change(screen.getByPlaceholderText("Nombres y apellidos"), { target: { value: "Ana Pérez" } });
    fireEvent.change(screen.getAllByPlaceholderText("nombre@correounivalle.edu.co")[0], { target: { value: "ana@correounivalle.edu.co" } });
    fireEvent.change(screen.getAllByPlaceholderText("nombre@correounivalle.edu.co")[1], { target: { value: "ana@correounivalle.edu.co" } });
    fireEvent.change(document.querySelector('input[type="date"]')!, { target: { value: "2000-01-01" } });
    fireEvent.change(screen.getByPlaceholderText("Crea una contraseña segura"), { target: { value: "Clave123" } });
    fireEvent.change(screen.getByPlaceholderText("Escríbela de nuevo"), { target: { value: "Clave123" } });
    fireEvent.click(screen.getByRole("button", { name: /Crear mi cuenta/ }));

    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toBe(mensaje);
    expect(alerta.textContent).not.toMatch(/correo|documento|contraseña/i);
  });

  it("no encuentra violaciones de accesibilidad en Login", async () => {
    const { container } = render(<Login onRegister={vi.fn()} />);
    await esperarSinViolacionesGraves(container);
  });

  it("no encuentra violaciones de accesibilidad en Register", async () => {
    const { container } = render(<Register onBack={vi.fn()} onDone={vi.fn()} />);
    await esperarSinViolacionesGraves(container);
  });
  it("asocia el error del número de documento con el campo en Login", () => {
    render(<Login onRegister={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /Ingresar/ }));

    const campo = screen.getByPlaceholderText("Escribe tu número");
    const error = screen.getByText(
      "Escribe entre 4 y 20 letras o números, sin espacios ni símbolos.",
    );
    const descripciones =
      campo.getAttribute("aria-describedby")?.split(" ") ?? [];

    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(descripciones).toContain(error.id);
  });
});