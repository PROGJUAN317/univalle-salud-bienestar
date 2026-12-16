// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import App from "@/App";
import { expiracionDe } from "@/lib/token";

const AHORA = Date.parse("2026-12-11T15:00:00.000Z");
const MINUTO = 60_000;
const jwt = (vence: number) => `x.${btoa(JSON.stringify({ sub: "1", exp: vence / 1000 }))}.x`;
const usuario = {
  id: "1", nombre_completo: "Ana Prueba", correo: "ana@correounivalle.edu.co", tipo_documento: "CC",
  numero_documento: "12345678", rol: "paciente", vinculo: "estudiante", debe_cambiar_contrasena: false,
};

let datos: Map<string, string>;
let logins: unknown[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(AHORA);
  datos = new Map();
  logins = [];
  vi.stubGlobal("sessionStorage", {
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => datos.set(clave, valor),
    removeItem: (clave: string) => datos.delete(clave),
  });
  vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL, opciones?: RequestInit) => {
    const ruta = String(entrada).replace("/api", "");
    if (ruta === "/auth/login") {
      const cuerpo = JSON.parse(String(opciones?.body));
      logins.push(cuerpo);
      return cuerpo.contrasena === "Correcta1"
        ? new Response(JSON.stringify({ token: jwt(AHORA + 480 * MINUTO) }))
        : new Response(JSON.stringify({ error: { codigo: "CREDENCIALES_INVALIDAS", mensaje: "Documento o contraseña incorrectos." } }), { status: 401 });
    }
    const cuerpo = ruta === "/auth/yo" ? { usuario }
      : ruta.startsWith("/profesionales") ? { profesionales: [] } : { datos: [], pagina: 1, limite: 100, total: 0 };
    return new Response(JSON.stringify(cuerpo));
  }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function abrir(minutos: number) {
  datos.set("nexo.token", jwt(AHORA + minutos * MINUTO));
  render(<App />);
  await screen.findByRole("heading", { name: "No tienes citas próximas" });
}

const enviar = (contrasena: string) => {
  const dialogo = screen.getByRole("dialog", { name: "Seguir conectado" });
  fireEvent.change(within(dialogo).getByLabelText("Contraseña"), { target: { value: contrasena } });
  fireEvent.click(within(dialogo).getByRole("button", { name: "Confirmar" }));
};

describe("aviso de fin de sesión", () => {
  it("lee el vencimiento del token y tolera uno que no es JWT", () => {
    expect(expiracionDe(jwt(AHORA))).toBe(AHORA);
    expect(expiracionDe("token-de-prueba")).toBeNull();
    expect(expiracionDe(null)).toBeNull();
  });

  it("aparece cinco minutos antes y no mueve el foco", async () => {
    await abrir(6);
    expect(screen.queryByRole("alert")).toBeNull();
    const boton = screen.getByRole("button", { name: "Cerrar sesión" });
    boton.focus();

    act(() => { vi.advanceTimersByTime(70_000); });

    expect(screen.getByRole("alert").textContent).toBe("Tu sesión terminará en menos de 5 minutos.");
    expect(document.activeElement).toBe(boton);
  });

  it("renueva la sesión con la contraseña sin cambiar de pantalla", async () => {
    await abrir(3);
    const titulo = screen.getByRole("heading", { level: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Seguir conectado" }));
    const violaciones = (await axe(document.body, { rules: { "color-contrast": { enabled: false } } })).violations;
    expect(violaciones).toEqual([]);

    enviar("Equivocada1");
    expect((await screen.findByText("Documento o contraseña incorrectos.")).getAttribute("role")).toBe("alert");
    expect(document.activeElement).toBe(screen.getByLabelText("Contraseña"));

    enviar("Correcta1");
    expect(await screen.findByText("Tu sesión continúa activa.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toBe(titulo);
    expect(datos.get("nexo.token")).toBe(jwt(AHORA + 480 * MINUTO));
    expect(logins.at(-1)).toEqual({ tipo_documento: "CC", numero_documento: "12345678", contrasena: "Correcta1" });
  });

  it("se puede descartar y no vuelve a insistir con la misma sesión", async () => {
    await abrir(3);
    fireEvent.click(screen.getByRole("button", { name: "Ahora no" }));
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.queryByRole("button", { name: "Seguir conectado" })).toBeNull();
  });

  it("si la sesión ya venció, todavía permite continuar", async () => {
    await abrir(1);
    act(() => { vi.advanceTimersByTime(70_000); });
    expect(screen.getByRole("alert").textContent).toContain("Tu sesión terminó.");
    expect(screen.getByRole("button", { name: "Seguir conectado" })).toBeTruthy();
  });
});
