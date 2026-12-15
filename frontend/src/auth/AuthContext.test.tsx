// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import App from "@/App";

const fetchSimulado = vi.fn();
const almacenamiento = new Map<string, string>();
const usuarioDePrueba = {
  id: "1",
  nombre_completo: "Ana Prueba",
  correo: "ana@correounivalle.edu.co",
  tipo_documento: "CC",
  numero_documento: "12345678",
  rol: "paciente",
  vinculo: "estudiante",
  debe_cambiar_contrasena: false,
};

function cargarSesion(token = "token-de-prueba") {
  almacenamiento.set("nexo.token", token);
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn((clave: string) => almacenamiento.get(clave) ?? null),
    setItem: vi.fn((clave: string, valor: string) => almacenamiento.set(clave, valor)),
    removeItem: vi.fn((clave: string) => almacenamiento.delete(clave)),
  });
}

beforeEach(() => {
  fetchSimulado.mockReset();
  almacenamiento.clear();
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
  vi.unstubAllGlobals();
});

describe("carga y expiración de sesión", () => {
  it("conserva la sesión y permite reintentar un error del servidor en /yo", async () => {
    cargarSesion();
    fetchSimulado
      .mockResolvedValueOnce(new Response(JSON.stringify({
        error: { codigo: "ERROR_INTERNO", mensaje: "Servicio temporalmente no disponible." },
      }), { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        usuario: usuarioDePrueba,
      }), { status: 200 }))
      // Inicio consulta la próxima cita y los profesionales.
      .mockResolvedValueOnce(new Response(JSON.stringify({ datos: [], pagina: 1, limite: 100, total: 0 })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ profesionales: [] })));

    const { container } = render(<App />);

    expect(await screen.findByText("Servicio temporalmente no disponible.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeTruthy();
    expect(almacenamiento.get("nexo.token")).toBe("token-de-prueba");
    const resultado = await axe(container);
    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("navigation", { name: "Menú de Usuario" })).toBeTruthy();
    expect(almacenamiento.get("nexo.token")).toBe("token-de-prueba");
    expect(fetchSimulado.mock.calls.filter(([ruta]) => ruta === "/api/auth/yo")).toHaveLength(2);
  });

  it.each(["SESION_EXPIRADA", "SESION_NO_VALIDA"])(
    "vuelve al login cuando /yo responde %s",
    async (codigo) => {
      cargarSesion();
      fetchSimulado.mockResolvedValueOnce(new Response(JSON.stringify({
        error: { codigo, mensaje: "Mensaje del servidor para la sesión." },
      }), { status: 401 }));

      render(<App />);

      expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
      expect(almacenamiento.has("nexo.token")).toBe(false);
      expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    },
  );

  it("borra la sesión y vuelve al login al cerrar desde el error de /yo", async () => {
    cargarSesion();
    fetchSimulado.mockResolvedValueOnce(new Response(JSON.stringify({
      error: { codigo: "ERROR_INTERNO", mensaje: "Error temporal." },
    }), { status: 500 }));

    render(<App />);
    expect(await screen.findByText("Error temporal.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
    expect(almacenamiento.has("nexo.token")).toBe(false);
  });
});
