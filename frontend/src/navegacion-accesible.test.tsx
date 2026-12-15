// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import App from "@/App";

const usuario = {
  id: "1", nombre_completo: "Ana Prueba", correo: "ana@correounivalle.edu.co", tipo_documento: "CC",
  numero_documento: "12345678", rol: "paciente", vinculo: "estudiante", debe_cambiar_contrasena: false,
};

function responder(ruta: string): unknown {
  if (ruta === "/api/auth/yo") return { usuario };
  if (ruta === "/api/especialidades") return { especialidades: ["psicologia"] };
  if (ruta.startsWith("/api/profesionales")) {
    return { profesionales: [{ id: "8", nombre_completo: "Carla Ruiz", especialidad: "psicologia" }] };
  }
  if (ruta.startsWith("/api/citas")) return { datos: [], pagina: 1, limite: 50, total: 0 };
  if (ruta === "/api/eventos") return { eventos: [] };
  if (ruta.startsWith("/api/inscripciones")) return { inscripciones: [] };
  return {};
}

function simular(token: string | null) {
  const datos = new Map(token ? [["nexo.token", token]] : []);
  vi.stubGlobal("sessionStorage", {
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => datos.set(clave, valor),
    removeItem: (clave: string) => datos.delete(clave),
  });
  vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL) => (
    new Response(JSON.stringify(responder(String(entrada))), { status: 200 })
  )));
}

const menu = () => screen.findByRole("navigation", { name: "Menú de Usuario" });

beforeEach(() => simular("token"));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("navegación accesible", () => {
  it("ofrece saltar al contenido principal como primer control", async () => {
    render(<App />);
    await menu();

    const primero = document.querySelector("a, button, input");
    expect(primero?.textContent).toBe("Saltar al contenido principal");
    expect(primero?.getAttribute("href")).toBe("#contenido");
    expect(screen.getByRole("main").id).toBe("contenido");
  });

  it("cambia el título, la marca del menú y el foco al cambiar de pantalla", async () => {
    render(<App />);
    const barra = await menu();
    expect(document.title).toBe("Inicio · nexo UV · Salud y Bienestar");
    // La carga inicial no mueve el foco.
    expect(document.activeElement).toBe(document.body);

    const boton = within(barra).getByRole("button", { name: "Eventos" });
    fireEvent.click(boton);

    const titulo = await screen.findByRole("heading", { level: 1, name: "Eventos para ti" });
    expect(document.title).toBe("Eventos · nexo UV · Salud y Bienestar");
    expect(document.activeElement).toBe(titulo);
    expect(boton.getAttribute("aria-current")).toBe("page");
    expect(within(barra).getByRole("button", { name: "Inicio" }).hasAttribute("aria-current")).toBe(false);
  });

  it("lleva el foco al encabezado de cada paso al agendar y marca el paso actual", async () => {
    render(<App />);
    fireEvent.click(within(await menu()).getByRole("button", { name: "Agendar cita" }));
    fireEvent.click(await screen.findByRole("button", { name: "Psicología" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Elige al profesional" }));
    const actual = document.querySelector('[aria-current="step"]');
    expect(actual?.textContent).toContain("Profesional");
  });

  it("cambia título y foco entre el ingreso y el registro", async () => {
    simular(null);
    render(<App />);
    expect(document.title).toBe("Iniciar sesión · nexo UV · Salud y Bienestar");

    fireEvent.click(screen.getByRole("button", { name: "Registrarse" }));

    expect(document.title).toBe("Crear cuenta · nexo UV · Salud y Bienestar");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });

  it("muestra el correo de ayuda en todas las pantallas", async () => {
    render(<App />);
    const barra = await menu();
    for (const nombre of ["Agendar cita", "Mis citas", "Eventos", "Mis inscripciones", "Perfil"]) {
      fireEvent.click(within(barra).getByRole("button", { name: nombre }));
      const pie = await screen.findByRole("contentinfo");
      expect(within(pie).getByRole("link").getAttribute("href")).toBe("mailto:bienestar.tulua@correounivalle.edu.co");
    }
  });

  it("el asistente se cierra con Escape y devuelve el foco a su botón", async () => {
    render(<App />);
    await menu();
    const boton = screen.getByRole("button", { name: "Pregúntale a Nexo" });
    fireEvent.click(boton);
    const panel = screen.getByRole("complementary", { name: "Asistente Nexo" });

    fireEvent.click(within(panel).getByRole("button", { name: "¿Cuál es el horario?" }));
    expect(within(panel).getByRole("status").textContent).toContain("lunes a sábado");

    fireEvent.keyDown(panel, { key: "Escape" });
    expect(screen.queryByRole("complementary", { name: "Asistente Nexo" })).toBeNull();
    expect(document.activeElement).toBe(boton);
  });

  it("no tiene violaciones de axe en la página completa, tampoco moderadas", async () => {
    render(<App />);
    const barra = await menu();
    for (const nombre of ["Mis citas", "Eventos", "Perfil"]) {
      fireEvent.click(within(barra).getByRole("button", { name: nombre }));
      await waitFor(() => expect(screen.queryByText(/^Cargando/)).toBeNull());
      const { violations } = await axe(document.body, { rules: { "color-contrast": { enabled: false } } });
      expect(violations.map(({ id, impact }) => `${id} (${impact})`)).toEqual([]);
    }
  });
});
