// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "@/App";

const fetchSimulado = vi.fn();
const guardarEnSesion = vi.fn();

beforeEach(() => {
  fetchSimulado.mockReset();
  guardarEnSesion.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn(() => null),
    setItem: guardarEnSesion,
    removeItem: vi.fn(),
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("registro exitoso", () => {
  it("muestra el mensaje 201 en Login y no guarda un token de sesión", async () => {
    const mensaje = "Cuenta creada. Ahora puedes iniciar sesión.";
    fetchSimulado.mockResolvedValue(new Response(JSON.stringify({ mensaje }), { status: 201 }));
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Registrarse" }));
    fireEvent.change(screen.getByPlaceholderText("Ej. 1110456789"), { target: { value: "12345678" } });
    fireEvent.change(screen.getByPlaceholderText("Nombres y apellidos"), { target: { value: "Ana Pérez" } });
    fireEvent.change(screen.getAllByPlaceholderText("nombre@correounivalle.edu.co")[0], { target: { value: "ana@correounivalle.edu.co" } });
    fireEvent.change(screen.getAllByPlaceholderText("nombre@correounivalle.edu.co")[1], { target: { value: "ana@correounivalle.edu.co" } });
    fireEvent.change(document.querySelector('input[type="date"]')!, { target: { value: "2000-01-01" } });
    fireEvent.change(screen.getByPlaceholderText("Crea una contraseña segura"), { target: { value: "Clave123" } });
    fireEvent.change(screen.getByPlaceholderText("Escríbela de nuevo"), { target: { value: "Clave123" } });
    fireEvent.click(screen.getByRole("button", { name: /Crear mi cuenta/ }));

    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(mensaje);
    expect((screen.getByRole("textbox", { name: "Número de documento" }) as HTMLInputElement).value).toBe("12345678");
    expect(fetchSimulado).toHaveBeenCalledOnce();
    expect(guardarEnSesion).not.toHaveBeenCalled();
  });
});