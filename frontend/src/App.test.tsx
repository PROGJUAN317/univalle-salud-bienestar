// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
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

describe("raíz de la aplicación", () => {
  it("usa el rol de /yo y no el sugerido por el token", async () => {
    cargarSesion("cabecera.eyJyb2wiOiJhZG1pbmlzdHJhZG9yIn0.firma");
    fetchSimulado.mockResolvedValueOnce(new Response(JSON.stringify({
      usuario: { ...usuarioDePrueba, rol: "paciente" },
    }), { status: 200 }));

    render(<App />);

    const menu = await screen.findByRole("navigation", { name: "Menú de Usuario" });
    expect(menu.textContent).toContain("Agendar cita");
    expect(menu.textContent).not.toContain("Usuarios");
    expect(screen.queryByRole("navigation", { name: "Menú de Administrador" })).toBeNull();
  });

  it.each([
    ["desconocido", { ...usuarioDePrueba, rol: "otro" }],
    ["ausente", Object.fromEntries(Object.entries(usuarioDePrueba).filter(([campo]) => campo !== "rol"))],
  ])("falla de forma cerrada si el rol está %s", async (_caso, usuario) => {
    cargarSesion();
    fetchSimulado.mockResolvedValueOnce(new Response(JSON.stringify({ usuario }), { status: 200 }));

    const { container } = render(<App />);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se pudo determinar el rol de la cuenta.",
    );
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByText("Bienvenido de nuevo")).toBeNull();

    const resultado = await axe(container);
    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

  it("no muestra una alerta de rol durante la carga ni sin sesión", async () => {
    const respuestaPerfil = new Response(JSON.stringify({
      usuario: usuarioDePrueba,
    }), { status: 200 });
    let resolver!: (respuesta: Response) => void;
    cargarSesion();
    fetchSimulado.mockImplementationOnce(() => new Promise<Response>((resolve) => {
      resolver = resolve;
    }));

    const { unmount } = render(<App />);
    expect(screen.getByText("Cargando…")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    unmount();

    vi.stubGlobal("sessionStorage", {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();

    await act(async () => resolver(respuestaPerfil));
  });
});
