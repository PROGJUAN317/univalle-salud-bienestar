// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import App from "@/App";
import { api } from "@/lib/api";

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

function completarCambioContrasena() {
  const campos = {
    contrasena_actual: "ClaveActual1",
    contrasena_nueva: "ClaveNueva2",
    confirmar_contrasena: "ClaveNueva2",
  };
  for (const [nombre, valor] of Object.entries(campos)) {
    fireEvent.change(document.querySelector(`[name="${nombre}"]`)!, {
      target: { value: valor },
    });
  }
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
  it("muestra el 400 de contraseña actual incorrecta sin cerrar sesión", async () => {
    cargarSesion();
    fetchSimulado
      .mockResolvedValueOnce(new Response(JSON.stringify({
        usuario: { ...usuarioDePrueba, debe_cambiar_contrasena: true },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        error: {
          codigo: "CONTRASENA_ACTUAL_INCORRECTA",
          mensaje: "La contraseña actual no es correcta.",
        },
      }), { status: 400 }));

    render(<App />);
    expect(await screen.findByRole("heading", { name: "Perfil" })).toBeTruthy();
    completarCambioContrasena();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "La contraseña actual no es correcta.",
    );
    expect(screen.queryByText("Tu sesión terminó. Ingresa de nuevo.")).toBeNull();
    expect(almacenamiento.get("nexo.token")).toBe("token-de-prueba");
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
  });

  it("muestra el mensaje del servidor cuando rechaza la política de contraseña", async () => {
    cargarSesion();
    fetchSimulado
      .mockResolvedValueOnce(new Response(JSON.stringify({
        usuario: { ...usuarioDePrueba, debe_cambiar_contrasena: true },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        error: {
          codigo: "DATOS_INVALIDOS",
          mensaje: "Hay datos por corregir.",
          detalles: [{
            campo: "contrasena_nueva",
            mensaje: "La contraseña debe incluir al menos un número.",
          }],
        },
      }), { status: 400 }));

    render(<App />);
    expect(await screen.findByRole("heading", { name: "Perfil" })).toBeTruthy();
    completarCambioContrasena();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));

    expect(await screen.findByText("La contraseña debe incluir al menos un número.")).toBeTruthy();
    expect(screen.getByText("Hay datos por corregir.", { exact: true })).toBeTruthy();
    expect(almacenamiento.get("nexo.token")).toBe("token-de-prueba");
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
  });

  it("limpia el bloqueo tras cambiar la contraseña y permite navegar", async () => {
    cargarSesion();
    fetchSimulado
      .mockResolvedValueOnce(new Response(JSON.stringify({
        usuario: { ...usuarioDePrueba, debe_cambiar_contrasena: true },
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        mensaje: "Contraseña actualizada.",
      }), { status: 200 }));

    render(<App />);
    expect(await screen.findByRole("heading", { name: "Perfil" })).toBeTruthy();
    expect(screen.getByText("Para continuar usando la plataforma, cambia tu contraseña temporal.")).toBeTruthy();
    completarCambioContrasena();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar contraseña" }));

    expect(await screen.findByText("Contraseña actualizada.")).toBeTruthy();
    expect(almacenamiento.get("nexo.token")).toBe("token-de-prueba");
    expect(fetchSimulado).toHaveBeenCalledTimes(2);

    const menu = screen.getByRole("navigation", { name: "Menú de Usuario" });
    expect(menu.textContent).toContain("Agendar cita");
    fireEvent.click(within(menu).getByRole("button", { name: "Agendar cita" }));

    expect(await screen.findByRole("heading", { name: "Agenda tu cita" })).toBeTruthy();
    expect(screen.queryByText("Para continuar usando la plataforma, cambia tu contraseña temporal.")).toBeNull();
    expect(almacenamiento.get("nexo.token")).toBe("token-de-prueba");
  });

  it("fuerza Perfil al recibir el 403 de cambio obligatorio sin cerrar sesión", async () => {
    cargarSesion();
    fetchSimulado
      .mockResolvedValueOnce(new Response(JSON.stringify({
        usuario: usuarioDePrueba,
      }), { status: 200 }))
      // Inicio consulta la próxima cita y los profesionales.
      .mockResolvedValueOnce(new Response(JSON.stringify({ datos: [], pagina: 1, limite: 100, total: 0 })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ profesionales: [] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        error: {
          codigo: "CAMBIO_CONTRASENA_REQUERIDO",
          mensaje: "Debes cambiar tu contraseña antes de continuar.",
        },
      }), { status: 403 }));

    const { container } = render(<App />);
    expect(await screen.findByRole("navigation", { name: "Menú de Usuario" })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "No tienes citas próximas" })).toBeTruthy();

    await act(async () => {
      await expect(api.get("/eventos")).rejects.toMatchObject({
        esCambioContrasenaRequerido: true,
      });
    });

    expect(await screen.findByRole("heading", { name: "Perfil" })).toBeTruthy();
    expect(screen.getByText("Para continuar usando la plataforma, cambia tu contraseña temporal.")).toBeTruthy();
    expect(screen.queryByText("Debes cambiar tu contraseña antes de continuar.")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("navigation", { name: "Menú de Usuario" }).textContent).toContain("Perfil");
    expect(screen.getByRole("navigation", { name: "Menú de Usuario" }).textContent).not.toContain("Agendar cita");
    expect(almacenamiento.get("nexo.token")).toBe("token-de-prueba");
    expect(fetchSimulado).toHaveBeenCalledTimes(4);

    const resultado = await axe(container);
    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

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

  it("permite al profesional abrir Mis citas desde su menú", async () => {
    cargarSesion();
    fetchSimulado.mockImplementation(async (entrada: RequestInfo | URL) => {
      const ruta = String(entrada);
      if (ruta === "/api/auth/yo") {
        return new Response(JSON.stringify({
          usuario: { ...usuarioDePrueba, rol: "profesional" },
        }), { status: 200 });
      }
      if (ruta === "/api/profesionales") {
        return new Response(JSON.stringify({ profesionales: [] }), { status: 200 });
      }
      if (ruta.startsWith("/api/citas?")) {
        return new Response(JSON.stringify({ datos: [], pagina: 1, limite: 50, total: 0 }), { status: 200 });
      }
      return new Response(JSON.stringify({ citas: [] }), { status: 200 });
    });

    render(<App />);
    const menu = await screen.findByRole("navigation", { name: "Menú de Profesional" });
    fireEvent.click(within(menu).getByRole("button", { name: "Mis citas" }));

    expect(await screen.findByRole("heading", { name: "Mis citas" })).toBeTruthy();
    expect(fetchSimulado.mock.calls.some(([ruta]) => String(ruta).startsWith("/api/citas?"))).toBe(true);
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
