// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "@/App";
import { AuthProvider } from "@/auth/AuthContext";
import Login from "./Login";

const fetchSimulado = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  fetchSimulado.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function responderConLimite() {
  fetchSimulado.mockResolvedValue(new Response(JSON.stringify({
    error: { codigo: "LIMITE", mensaje: "Espera antes de intentarlo de nuevo." },
  }), { status: 429, headers: { "Retry-After": "2" } }));
}

async function vaciarSolicitudes() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

async function avanzarMilisegundos(milisegundos: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milisegundos);
  });
}

describe("límite de intentos en los formularios", () => {
  it("deshabilita Register y habilita al terminar Retry-After", async () => {
    responderConLimite();
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Registrarse" }));
    fireEvent.change(screen.getByPlaceholderText("Ej. 1110456789"), { target: { value: "12345678" } });
    fireEvent.change(screen.getByPlaceholderText("Nombres y apellidos"), { target: { value: "Ana Pérez" } });
    fireEvent.change(screen.getAllByPlaceholderText("nombre@correounivalle.edu.co")[0], { target: { value: "ana@correounivalle.edu.co" } });
    fireEvent.change(screen.getAllByPlaceholderText("nombre@correounivalle.edu.co")[1], { target: { value: "ana@correounivalle.edu.co" } });
    fireEvent.change(document.querySelector('input[type="date"]')!, { target: { value: "2000-01-01" } });
    fireEvent.change(screen.getByPlaceholderText("Crea una contraseña segura"), { target: { value: "Clave123" } });
    fireEvent.change(screen.getByPlaceholderText("Escríbela de nuevo"), { target: { value: "Clave123" } });
    const boton = screen.getByRole("button", { name: /Crear mi cuenta/ });

    await act(async () => {
      fireEvent.click(boton);
      await vaciarSolicitudes();
    });

    expect(boton.hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("alert").textContent).toBe("Espera antes de intentarlo de nuevo.");
    expect(screen.getByRole("status").textContent).toBe("Por seguridad, espera antes de intentar de nuevo.");
    expect(
      screen
        .getByText("Podrás intentarlo de nuevo en 2 segundos.")
        .getAttribute("aria-hidden"),
    ).toBe("true");

    await avanzarMilisegundos(1000);

    expect(screen.getByRole("status").textContent).toBe(
      "Por seguridad, espera antes de intentar de nuevo.",
    );

    expect(
      screen
        .getByText("Podrás intentarlo de nuevo en 1 segundos.")
        .getAttribute("aria-hidden"),
    ).toBe("true");

    await avanzarMilisegundos(1000);

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(/Podrás intentarlo de nuevo en/)).toBeNull();
    expect(boton.hasAttribute("disabled")).toBe(false);
  });

  it("deshabilita Login y habilita al terminar Retry-After", async () => {
    responderConLimite();
    render(<AuthProvider><Login onRegister={vi.fn()} /></AuthProvider>);
    fireEvent.change(screen.getByPlaceholderText("Escribe tu número"), { target: { value: "12345678" } });
    fireEvent.change(screen.getByPlaceholderText("Tu contraseña"), { target: { value: "Clave123" } });
    const boton = screen.getByRole("button", { name: /Ingresar/ });

    await act(async () => {
      fireEvent.click(boton);
      await vaciarSolicitudes();
    });

    expect(boton.hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("alert").textContent).toBe("Espera antes de intentarlo de nuevo.");
    expect(screen.getByRole("status").textContent).toBe("Por seguridad, espera antes de intentar de nuevo.");
    expect(
      screen
        .getByText("Podrás intentarlo de nuevo en 2 segundos.")
        .getAttribute("aria-hidden"),
    ).toBe("true");

    await avanzarMilisegundos(1000);

    expect(screen.getByRole("status").textContent).toBe(
      "Por seguridad, espera antes de intentar de nuevo.",
    );

    expect(
      screen
        .getByText("Podrás intentarlo de nuevo en 1 segundos.")
        .getAttribute("aria-hidden"),
    ).toBe("true");

    await avanzarMilisegundos(1000);

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText(/Podrás intentarlo de nuevo en/)).toBeNull();
    expect(boton.hasAttribute("disabled")).toBe(false);
  });
});
