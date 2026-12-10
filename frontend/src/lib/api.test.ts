import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, onSesionExpirada, sesion } from "./api";

const storage = new Map<string, string>();
const fetchMock = vi.fn();

beforeEach(() => {
  storage.clear();
  fetchMock.mockReset();
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn((key: string) => storage.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => storage.set(key, value)),
    removeItem: vi.fn((key: string) => storage.delete(key)),
  });
  vi.stubGlobal("fetch", fetchMock);
  onSesionExpirada(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
  onSesionExpirada(null);
});

describe("cliente API", () => {
  it("envía el token de sesión en las solicitudes autenticadas", async () => {
    sesion.guardar("token-de-prueba");
    fetchMock.mockResolvedValue(new Response('{"ok":true}', { status: 200 }));

    await expect(api.get<{ ok: boolean }>("/auth/yo")).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/yo", {
      method: "GET",
      headers: { Accept: "application/json", Authorization: "Bearer token-de-prueba" },
      body: undefined,
    });
  });

  it("convierte los errores del servidor en ApiError con detalles de campo", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      error: {
        codigo: "DATOS_INVALIDOS",
        mensaje: "Revisa los datos.",
        detalles: [{ campo: "correo", mensaje: "Correo inválido." }],
      },
    }), { status: 400 }));

    const error = await api.post("/auth/registro", {}).catch((error: unknown) => error);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, codigo: "DATOS_INVALIDOS" });
    expect((error as ApiError).mensajeDe("correo")).toBe("Correo inválido.");
  });

  it("expone Retry-After en segundos para respuestas 429", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      error: { codigo: "LIMITE", mensaje: "Intenta más tarde." },
    }), { status: 429, headers: { "Retry-After": "37" } }));

    await expect(api.post("/auth/registro", {})).rejects.toMatchObject({
      status: 429,
      reintentarEn: 37,
    });
  });

  it("notifica cuando la sesión venció o ya no es válida", async () => {
    const alExpirar = vi.fn();
    onSesionExpirada(alExpirar);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      error: { codigo: "SESION_EXPIRADA", mensaje: "Inicia sesión nuevamente." },
    }), { status: 401 }));

    await expect(api.get("/auth/yo")).rejects.toBeInstanceOf(ApiError);

    expect(alExpirar).toHaveBeenCalledOnce();
  });

  it("no cierra la sesión por credenciales inválidas durante el login", async () => {
    const alExpirar = vi.fn();
    onSesionExpirada(alExpirar);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      error: { codigo: "CREDENCIALES_INVALIDAS", mensaje: "Datos incorrectos." },
    }), { status: 401 }));

    await expect(api.post("/auth/login", {})).rejects.toBeInstanceOf(ApiError);

    expect(alExpirar).not.toHaveBeenCalled();
  });

  it("reconoce el 403 que requiere cambio de contraseña sin cerrar la sesión", async () => {
    const alExpirar = vi.fn();
    onSesionExpirada(alExpirar);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      error: {
        codigo: "CAMBIO_CONTRASENA_REQUERIDO",
        mensaje: "Debes cambiar tu contraseña antes de continuar.",
      },
    }), { status: 403 }));

    const error = await api.get("/eventos").catch((error: unknown) => error);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 403,
      codigo: "CAMBIO_CONTRASENA_REQUERIDO",
      esCambioContrasenaRequerido: true,
    });
    expect(alExpirar).not.toHaveBeenCalled();
  });

  it("presenta los errores de red con el código SIN_CONEXION", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    await expect(api.get("/eventos")).rejects.toMatchObject({
      status: 0,
      codigo: "SIN_CONEXION",
    });
  });
});
