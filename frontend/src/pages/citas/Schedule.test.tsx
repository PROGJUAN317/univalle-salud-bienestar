// @vitest-environment jsdom
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import Login from "@/pages/Login";
import { onSesionExpirada } from "@/lib/api";
import type { ProfesionalConsulta } from "@/lib/types";
import Schedule from "./Schedule";

const fetchSimulado = vi.fn<typeof fetch>();
const profesionalPsicologia: ProfesionalConsulta = {
  id: "12",
  nombre_completo: "Ana Prueba",
  especialidad: "psicologia",
};

function respuestaJson(cuerpo: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers });
}

function simularBackend({
  profesionales = [profesionalPsicologia],
  horarios = ["10:00", "19:00"],
}: {
  profesionales?: ProfesionalConsulta[];
  horarios?: string[];
} = {}) {
  fetchSimulado.mockImplementation(async (entrada) => {
    const ruta = String(entrada);
    if (ruta === "/api/especialidades") {
      return respuestaJson({ especialidades: ["psicologia", "odontologia"] });
    }
    if (ruta.startsWith("/api/profesionales?")) {
      return respuestaJson({ profesionales });
    }
    if (ruta.includes("/disponibilidad?")) {
      return respuestaJson({ fecha: "2026-12-09", horarios });
    }
    return respuestaJson({ error: { codigo: "RUTA_NO_ENCONTRADA", mensaje: "Ruta simulada no encontrada." } }, 404);
  });
}

async function abrirCalendario() {
  const { container } = render(<Schedule role="paciente" />);
  fireEvent.click(await screen.findByRole("button", { name: /Psicología/ }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(await screen.findByRole("button", { name: "Ana Prueba" }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  return container;
}

async function abrirHoras(horarios = ["10:00", "19:00"]) {
  simularBackend({ horarios });
  const container = await abrirCalendario();
  fireEvent.click(screen.getByRole("button", { name: /^miércoles, 9 de diciembre de 2026$/ }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  if (horarios.length === 0) {
    await screen.findByRole("heading", { name: "Sin horas libres" });
  } else {
    await screen.findByRole("button", { name: /10:00/ });
  }
  return container;
}

function AgendaConSesion() {
  const { sesionTerminada } = useAuth();
  const [mostrarAgenda, setMostrarAgenda] = useState(false);

  useEffect(() => setMostrarAgenda(true), []);

  if (!mostrarAgenda) return null;
  return sesionTerminada
    ? <Login onRegister={vi.fn()} />
    : <Schedule role="paciente" />;
}

beforeEach(() => {
  vi.stubEnv("TZ", "Pacific/Auckland");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T02:00:00.000Z"));
  fetchSimulado.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  onSesionExpirada(null);
});

afterEach(() => {
  cleanup();
  onSesionExpirada(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Schedule", () => {
  it("usa hoy en Bogotá, deshabilita fechas pasadas y domingos, y formatea los extremos horarios", async () => {
    simularBackend();
    await abrirCalendario();

    const pasado = screen.getByRole("button", { name: /^martes, 8 de diciembre de 2026$/ });
    const hoyBogota = screen.getByRole("button", { name: /^miércoles, 9 de diciembre de 2026$/ });
    const domingo = screen.getByRole("button", { name: /^domingo, 13 de diciembre de 2026$/ });
    expect(pasado.hasAttribute("disabled")).toBe(true);
    expect(hoyBogota.hasAttribute("disabled")).toBe(false);
    expect(domingo.hasAttribute("disabled")).toBe(true);

    fireEvent.click(hoyBogota);
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByRole("button", { name: "10:00 · Disponible" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "19:00 · Disponible" })).toBeTruthy();
  });

  it("muestra profesionales reales y deshabilita las horas ocupadas con su texto", async () => {
    await abrirHoras(["10:00", "19:00"]);

    expect(fetchSimulado.mock.calls.some(([ruta]) => String(ruta) === "/api/profesionales?especialidad=psicologia")).toBe(true);
    const ocupada = screen.getByRole("button", { name: "11:00 · Ocupado" });
    expect(ocupada.hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "10:00 · Disponible" })).toBeTruthy();
  });

  it("muestra el estado vacío cuando la especialidad no tiene profesionales", async () => {
    simularBackend({ profesionales: [] });
    render(<Schedule role="paciente" />);
    fireEvent.click(await screen.findByRole("button", { name: /Psicología/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByRole("heading", { name: "Sin profesionales" })).toBeTruthy();
  });

  it("muestra el estado propio de disponibilidad sin horas libres", async () => {
    await abrirHoras([]);

    expect(screen.getByText("No hay horas disponibles para esta fecha. Selecciona otra fecha.")).toBeTruthy();
  });

  it("mantiene deshabilitada la confirmación, explica el alcance y no muestra vista previa", async () => {
    await abrirHoras(["10:00", "19:00"]);

    expect(screen.getByRole("button", { name: /Confirmar cita/ }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Esta versión solo consulta disponibilidad y aún no registra citas. No se creará ninguna cita.")).toBeTruthy();
    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
  });

  it.each([
    { status: 400, codigo: "DATOS_INVALIDOS", mensaje: "Hay datos por corregir." },
    { status: 403, codigo: "SIN_PERMISO", mensaje: "No tienes permiso para consultar." },
    { status: 404, codigo: "PROFESIONAL_NO_ENCONTRADO", mensaje: "El profesional indicado no está activo." },
  ])("muestra el mensaje del servidor para HTTP $status", async ({ status, codigo, mensaje }) => {
    fetchSimulado.mockResolvedValue(respuestaJson({ error: { codigo, mensaje } }, status));
    render(<Schedule role="paciente" />);

    expect((await screen.findByRole("alert")).textContent).toContain(mensaje);
  });

  it("tras un 401 notifica el fin de sesión y vuelve al login con el mensaje exacto", async () => {
    fetchSimulado.mockResolvedValue(respuestaJson({
      error: { codigo: "SESION_EXPIRADA", mensaje: "Sesión no válida. Inicia sesión de nuevo." },
    }, 401));
    render(<AuthProvider><AgendaConSesion /></AuthProvider>);

    expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
  });

  it("respeta Retry-After con temporizador y reintento deshabilitado", async () => {
    fetchSimulado.mockResolvedValue(respuestaJson({
      error: { codigo: "LIMITE_DE_SOLICITUDES", mensaje: "Intenta más tarde." },
    }, 429, { "Retry-After": "37" }));
    render(<Schedule role="paciente" />);

    expect((await screen.findByRole("alert")).textContent).toContain("Intenta más tarde.");
    expect(screen.getByRole("status").textContent).toBe("Podrás reintentar en 37 s.");
    expect(screen.getByRole("button", { name: "Reintentar" }).hasAttribute("disabled")).toBe(true);
  });

  it("sin Retry-After muestra solo el mensaje del servidor y permite reintentar", async () => {
    fetchSimulado.mockResolvedValue(respuestaJson({
      error: { codigo: "LIMITE_DE_SOLICITUDES", mensaje: "Espera un momento." },
    }, 429));
    render(<Schedule role="paciente" />);

    expect((await screen.findByRole("alert")).textContent).toContain("Espera un momento.");
    expect(screen.queryByText(/Podrás reintentar en/)).toBeNull();
    expect(screen.getByRole("button", { name: "Reintentar" }).hasAttribute("disabled")).toBe(false);
  });

  it("no tiene violaciones graves o críticas de axe cuando está cargada", async () => {
    const container = await abrirHoras(["10:00", "19:00"]);
    const resultado = await axe(container);

    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });
});