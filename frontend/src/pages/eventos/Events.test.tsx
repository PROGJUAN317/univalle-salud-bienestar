// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import Login from "@/pages/Login";
import Events from "./Events";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T20:00:00-05:00"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const eventoDePrueba = {
  id: "42",
  nombre: "Taller de bienestar",
  descripcion: null,
  fecha_hora: "2026-12-13T15:00:00.000Z",
  cupos: 20,
  estado: "activo",
  cupos_ocupados: 5,
  cupos_restantes: 15,
};

function respuestaEventos(eventos: typeof eventoDePrueba[] = [eventoDePrueba]) {
  return new Response(JSON.stringify({ eventos }), { status: 200 });
}

function respuestaError(status: number, codigo: string, mensaje: string, retryAfter?: string) {
  return new Response(JSON.stringify({ error: { codigo, mensaje } }), {
    status,
    headers: retryAfter ? { "Retry-After": retryAfter } : undefined,
  });
}

function EventsConSesion() {
  const { sesionTerminada } = useAuth();
  return sesionTerminada ? <Login onRegister={vi.fn()} /> : <Events />;
}

describe("eventos de comunidad", () => {
  it("no tiene violaciones graves de accesibilidad", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaEventos()));
    const { container } = render(<Events />);
    await screen.findByRole("heading", { name: "Taller de bienestar" });

    const resultado = await axe(container);
    expect(
      resultado.violations.filter(
        ({ impact }) => impact === "serious" || impact === "critical",
      ),
    ).toEqual([]);
  });

  it("muestra los cuatro mensajes literales según el estado del evento o inscripción", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos([
        { ...eventoDePrueba, id: "42", cupos_restantes: 0 },
        { ...eventoDePrueba, id: "43", fecha_hora: "2026-12-10T15:00:00.000Z" },
        { ...eventoDePrueba, id: "44", estado: "cancelado" },
        { ...eventoDePrueba, id: "45" },
      ]))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        inscripcion: { id: "82", estado: "activa" },
      }), { status: 201 })));
    const { container } = render(<Events />);

    expect(await screen.findByText("Este evento ya no tiene cupos disponibles.")).toBeTruthy();
    expect(screen.getByText("Este evento ya ocurrió.")).toBeTruthy();
    expect(screen.getByText("Este evento fue cancelado.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Inscribirme" }));
    expect(await screen.findByText("Ya tienes una inscripción activa en este evento.")).toBeTruthy();
    const resultado = await axe(container);
    expect(
      resultado.violations.filter(
        ({ impact }) => impact === "serious" || impact === "critical",
      ),
    ).toEqual([]);
  });

  it("tras 201 actualiza la inscripción y cupos sin volver a cargar el catálogo", async () => {
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(new Response(JSON.stringify({
        inscripcion: { id: "81", estado: "activa" },
      }), { status: 201 }));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events />);

    fireEvent.click(await screen.findByRole("button", { name: "Inscribirme" }));

    expect(await screen.findByText("Tu inscripción a “Taller de bienestar” fue confirmada.")).toBeTruthy();
    expect(screen.getByText("6 de 20 cupos ocupados · 14 disponibles")).toBeTruthy();
    expect(screen.getByText("Ya tienes una inscripción activa en este evento.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ya inscrito" }).hasAttribute("disabled")).toBe(true);
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
    expect(fetchSimulado.mock.calls[1][1]?.method).toBe("POST");
    expect(fetchSimulado.mock.calls[1][0]).toBe("/api/eventos/42/inscripciones");
  });

  it.each([
    ["CUPOS_AGOTADOS", "Este evento ya no tiene cupos disponibles."],
    ["INSCRIPCION_DUPLICADA", "Ya tienes una inscripción activa en este evento."],
    ["EVENTO_NO_DISPONIBLE", "Este evento fue cancelado."],
    ["EVENTO_NO_DISPONIBLE", "Este evento ya ocurrió."],
  ])("muestra el mensaje contractual de %s", async (codigo, mensaje) => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(409, codigo, mensaje)));
    render(<Events />);

    fireEvent.click(await screen.findByRole("button", { name: "Inscribirme" }));

    expect((await screen.findByRole("alert")).textContent).toContain(mensaje);
  });

  it("ante 401 devuelve a Login mediante el manejo global de sesión", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(
        401,
        "SESION_EXPIRADA",
        "Sesión no válida. Inicia sesión de nuevo.",
      )));
    render(<AuthProvider><EventsConSesion /></AuthProvider>);

    fireEvent.click(await screen.findByRole("button", { name: "Inscribirme" }));

    expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
  });

  it("muestra el mensaje de 429 y el tiempo de Retry-After", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(
        429,
        "LIMITE_DE_SOLICITUDES",
        "Demasiadas solicitudes.",
        "45",
      )));
    render(<Events />);

    fireEvent.click(await screen.findByRole("button", { name: "Inscribirme" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Demasiadas solicitudes. Puedes intentarlo de nuevo en 45 segundos.",
    );
    expect(screen.getByRole("button", { name: "Inscribirme" }).hasAttribute("disabled")).toBe(false);
  });

  it("muestra cupos, descripción nula y la fecha en hora de Bogotá", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaEventos()));
    render(<Events />);

    expect(await screen.findByRole("heading", { name: "Taller de bienestar" })).toBeTruthy();
    expect(screen.getByText("Descripción no disponible.")).toBeTruthy();
    expect(screen.getByText(/5 de 20 cupos ocupados · 15 disponibles/)).toBeTruthy();
    expect(screen.getByText("13 de diciembre de 2026 a las 10:00 a. m.")).toBeTruthy();
    expect(screen.queryByText(/participantes/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Inscribirme" }).hasAttribute("disabled")).toBe(false);
  });

  it("marca los eventos sin cupos y cancelados con texto", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaEventos([
      { ...eventoDePrueba, id: "43", cupos_ocupados: 20, cupos_restantes: 0 },
      { ...eventoDePrueba, id: "44", estado: "cancelado" },
    ])));
    render(<Events />);

    expect(await screen.findByRole("button", { name: "Sin cupos disponibles" })).toBeTruthy();
    expect(screen.getByText("Este evento fue cancelado.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Inscripción no disponible" })).toBeTruthy();
  });

  it.each([
    [400, "DATOS_INVALIDOS"],
    [401, "SESION_NO_VALIDA"],
    [403, "SIN_PERMISO"],
    [404, "EVENTO_NO_ENCONTRADO"],
    [429, "LIMITE_DE_SOLICITUDES"],
  ])("muestra el mensaje del servidor en HTTP %i y permite reintentar", async (status, codigo) => {
    const mensaje = `Mensaje del servidor ${status}.`;
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        error: { codigo, mensaje },
      }), { status }))
      .mockResolvedValueOnce(respuestaEventos());
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events />);

    expect((await screen.findByRole("alert")).textContent).toContain(mensaje);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Taller de bienestar" })).toBeTruthy();
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
  });

  it("presenta el estado de carga mientras espera la respuesta", async () => {
    let resolver!: (respuesta: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => {
      resolver = resolve;
    })));
    render(<Events />);

    expect(screen.getByRole("status").textContent).toBe("Cargando eventos…");
    await act(async () => resolver(respuestaEventos()));
    expect(await screen.findByRole("heading", { name: "Taller de bienestar" })).toBeTruthy();
  });
});
