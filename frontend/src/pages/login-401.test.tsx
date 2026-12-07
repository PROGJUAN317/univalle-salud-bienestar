// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AuthProvider } from "@/auth/AuthContext";
import Login from "./Login";

const fetchSimulado = vi.fn();

beforeEach(() => {
  fetchSimulado.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("rechazo de credenciales en Login", () => {
  it("muestra exactamente el mensaje del servidor en una respuesta 401", async () => {
    const mensaje = "Documento o contraseña incorrectos.";
    fetchSimulado.mockResolvedValue(new Response(JSON.stringify({
      error: { codigo: "CREDENCIALES_INVALIDAS", mensaje },
    }), { status: 401 }));
    render(<AuthProvider><Login onRegister={vi.fn()} /></AuthProvider>);

    fireEvent.change(screen.getByPlaceholderText("Escribe tu número"), { target: { value: "12345678" } });
    fireEvent.change(screen.getByPlaceholderText("Tu contraseña"), { target: { value: "incorrecta" } });
    fireEvent.click(screen.getByRole("button", { name: /Ingresar/ }));

    expect((await screen.findByRole("alert")).textContent).toBe(mensaje);
    expect(fetchSimulado).toHaveBeenCalledOnce();
  });
});
