// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    expect(screen.queryByText("Tu sesión terminó. Ingresa de nuevo.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    expect(fetchSimulado).toHaveBeenCalledOnce();
  });
    it("muestra el aviso cuando la sesión inicial ha expirado", async () => {
    const almacenamiento = new Map([["nexo.token", "token-de-prueba"]]);

    vi.stubGlobal("sessionStorage", {
      getItem: vi.fn((clave: string) => almacenamiento.get(clave) ?? null),
      setItem: vi.fn((clave: string, valor: string) => almacenamiento.set(clave, valor)),
      removeItem: vi.fn((clave: string) => almacenamiento.delete(clave)),
    });

    fetchSimulado.mockResolvedValue(new Response(JSON.stringify({
      error: {
        codigo: "SESION_EXPIRADA",
        mensaje: "Sesión no válida. Inicia sesión de nuevo.",
      },
    }), { status: 401 }));

    render(<AuthProvider><Login onRegister={vi.fn()} /></AuthProvider>);

    expect(
      await screen.findByText("Tu sesión terminó. Ingresa de nuevo."),
    ).toBeTruthy();

    expect(fetchSimulado).toHaveBeenCalledOnce();
  });
    it.each([
    {
      descripcion: "fallo de conexión",
      preparar: () =>
        fetchSimulado.mockRejectedValueOnce(new TypeError("fetch failed")),
      mensaje:
        "No pudimos conectarnos con el servidor. Revisa tu conexión e intenta de nuevo.",
    },
    {
      descripcion: "respuesta 503",
      preparar: () =>
        fetchSimulado.mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: {
                codigo: "SERVICIO_NO_DISPONIBLE",
                mensaje: "Servicio temporalmente no disponible.",
              },
            }),
            { status: 503 },
          ),
        ),
      mensaje: "Servicio temporalmente no disponible.",
    },
  ])(
    "permite reintentar en Login tras $descripcion",
    async ({ preparar, mensaje }) => {
      preparar();

      fetchSimulado
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ token: "token-prueba" }), {
            status: 200,
          }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              usuario: {
                id: "1",
                nombre_completo: "Ana Prueba",
                correo: "ana@correounivalle.edu.co",
                tipo_documento: "CC",
                numero_documento: "12345678",
                rol: "paciente",
                vinculo: "estudiante",
                debe_cambiar_contrasena: false,
              },
            }),
            { status: 200 },
          ),
        );

      render(
        <AuthProvider>
          <Login onRegister={vi.fn()} />
        </AuthProvider>,
      );

      fireEvent.change(screen.getByPlaceholderText("Escribe tu número"), {
        target: { value: "12345678" },
      });

      fireEvent.change(screen.getByPlaceholderText("Tu contraseña"), {
        target: { value: "Clave123" },
      });

      fireEvent.click(screen.getByRole("button", { name: /Ingresar/ }));

      expect(await screen.findByText(mensaje)).toBeTruthy();

      fireEvent.click(
        screen.getByRole("button", { name: "Reintentar" }),
      );

      await waitFor(() =>
        expect(fetchSimulado).toHaveBeenCalledTimes(3),
      );

      expect(
        screen.queryByRole("button", { name: "Reintentar" }),
      ).toBeNull();
    },
  );
});
