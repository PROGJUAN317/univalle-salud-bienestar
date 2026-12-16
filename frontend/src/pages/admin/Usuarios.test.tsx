// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "vitest-axe";
import Usuarios from "./Usuarios";

const refrescarPerfil = vi.fn(() => Promise.resolve());
vi.mock("@/auth/AuthContext", () => ({
  useUsuario: () => ({ id: 1, nombre_completo: "Admin Prueba", rol: "administrador" }),
  useAuth: () => ({ refrescarPerfil }),
}));

const ana = { id: "7", nombre_completo: "Ana Prueba", tipo_documento: "CC", numero_documento: "900123" };

type Respuesta = { status: number; cuerpo: unknown; cabeceras?: Record<string, string> };
let busqueda: Respuesta | Error;
let cambio: Respuesta;
let solicitudes: { metodo: string; ruta: string; cuerpo: unknown }[];

const error = (status: number, codigo: string, mensaje: string, extra = {}): Respuesta =>
  ({ status, cuerpo: { error: { codigo, mensaje, ...extra } } });

beforeEach(() => {
  refrescarPerfil.mockClear();
  busqueda = { status: 200, cuerpo: { usuarios: [ana] } };
  cambio = { status: 200, cuerpo: { usuario: { id: "7", nombre_completo: "Ana Prueba", rol: "administrador", activo: true } } };
  solicitudes = [];
  vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL, opciones?: RequestInit) => {
    const metodo = opciones?.method ?? "GET";
    solicitudes.push({
      metodo, ruta: String(entrada), cuerpo: opciones?.body ? JSON.parse(String(opciones.body)) : undefined,
    });
    const respuesta = metodo === "PATCH" ? cambio : busqueda;
    if (respuesta instanceof Error) throw respuesta;
    return new Response(JSON.stringify(respuesta.cuerpo), { status: respuesta.status, headers: respuesta.cabeceras });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function buscar(documento = "900123") {
  fireEvent.change(screen.getByLabelText(/^Número de documento/), { target: { value: documento } });
  fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
}

async function abrir(accion: "Cambiar rol" | "Activar o desactivar") {
  render(<Usuarios />);
  buscar();
  const boton = await screen.findByRole("button", { name: new RegExp(`^${accion}: Ana Prueba`) });
  boton.focus();
  fireEvent.click(boton);
  return boton;
}

function elegir(valor: string) {
  fireEvent.change(screen.getByRole("combobox"), { target: { value: valor } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar cambio" }));
}

describe("búsqueda de cuentas", () => {
  it("busca por el documento sin espacios y muestra a la persona", async () => {
    render(<Usuarios />);
    buscar(" 900123 ");
    expect(await screen.findByText("Ana Prueba")).toBeTruthy();
    expect(screen.getByText("CC · 900123")).toBeTruthy();
    expect(solicitudes).toEqual([{ metodo: "GET", ruta: "/api/usuarios?documento=900123", cuerpo: undefined }]);
  });

  it.each(["", "123", "1".repeat(21), "12 34"])("rechaza «%s» sin llamar al servidor y enfoca el campo", (documento) => {
    render(<Usuarios />);
    buscar(documento);
    expect(screen.getByRole("alert").textContent).toContain("entre 4 y 20 letras o números");
    expect(document.activeElement).toBe(screen.getByLabelText(/^Número de documento/));
    expect(solicitudes).toEqual([]);
  });

  it.each(["1234", "A".repeat(20)])("límite: acepta %s", async (documento) => {
    render(<Usuarios />);
    buscar(documento);
    expect(await screen.findByText("Ana Prueba")).toBeTruthy();
  });

  it("avisa cuando no hay coincidencias", async () => {
    busqueda = { status: 200, cuerpo: { usuarios: [] } };
    render(<Usuarios />);
    buscar();
    expect(await screen.findByText("No hay ninguna cuenta con ese número de documento.")).toBeTruthy();
  });

  it.each([
    ["429", { ...error(429, "LIMITE", "Demasiados intentos."), cabeceras: { "Retry-After": "30" } }, "en 30 segundos"],
    ["503", error(503, "BASE_DATOS_NO_DISPONIBLE", "Servicio no disponible."), "Servicio no disponible."],
    ["sin conexión", new Error("red"), "No pudimos conectarnos"],
  ])("muestra el error %s y permite repetir", async (_caso, respuesta, texto) => {
    busqueda = respuesta;
    render(<Usuarios />);
    buscar();
    expect((await screen.findByRole("alert")).textContent).toContain(texto);
    expect(screen.getByRole("button", { name: "Buscar" }).hasAttribute("disabled")).toBe(false);
  });
});

describe("cambio de rol y estado", () => {
  it("cambia el rol, informa el resultado y devuelve el foco", async () => {
    const boton = await abrir("Cambiar rol");
    elegir("administrador");
    expect(await screen.findByText(/Cambio guardado/)).toBeTruthy();
    expect(screen.getByText(/Cambio guardado/).textContent).toContain("rol Administrador y su cuenta está activa");
    expect(solicitudes[1]).toEqual({ metodo: "PATCH", ruta: "/api/usuarios/7/rol", cuerpo: { rol: "administrador" } });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(boton);
    expect(refrescarPerfil).not.toHaveBeenCalled();
  });

  it.each([["activa", true], ["inactiva", false]])("envía el estado %s como %s", async (valor, activo) => {
    await abrir("Activar o desactivar");
    elegir(valor);
    await waitFor(() => expect(solicitudes[1]).toEqual({
      metodo: "PATCH", ruta: "/api/usuarios/7/estado", cuerpo: { activo },
    }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("no preselecciona un valor ni envía sin elegir", async () => {
    await abrir("Cambiar rol");
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambio" }));
    expect(screen.getByRole("alert").textContent).toBe("Elige una opción.");
    expect(solicitudes).toHaveLength(1);
  });

  it("conserva el diálogo y muestra el rechazo del último administrador", async () => {
    cambio = error(409, "ULTIMO_ADMINISTRADOR", "El sistema quedaría sin administradores activos.");
    await abrir("Activar o desactivar");
    elegir("inactiva");
    expect((await screen.findByRole("alert")).textContent).toBe("El sistema quedaría sin administradores activos.");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByText(/Cambio guardado/)).toBeNull();
  });

  it("advierte si es la propia cuenta y actualiza la sesión al guardar", async () => {
    busqueda = { status: 200, cuerpo: { usuarios: [{ ...ana, id: "1" }] } };
    await abrir("Cambiar rol");
    expect(screen.getByText(/Esta es tu propia cuenta/)).toBeTruthy();
    elegir("paciente");
    await waitFor(() => expect(refrescarPerfil).toHaveBeenCalledTimes(1));
  });

  it("ignora el doble envío", async () => {
    await abrir("Cambiar rol");
    elegir("paciente");
    fireEvent.submit(screen.getByRole("combobox").closest("form")!);
    await screen.findByText(/Cambio guardado/);
    expect(solicitudes.filter(({ metodo }) => metodo === "PATCH")).toHaveLength(1);
  });

  it("no tiene violaciones graves de accesibilidad con el diálogo abierto", async () => {
    await abrir("Cambiar rol");
    const { violations } = await axe(document.body, { rules: { "color-contrast": { enabled: false } } });
    expect(violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });
});
