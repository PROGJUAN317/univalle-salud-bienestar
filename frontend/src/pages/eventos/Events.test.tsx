// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import Events from "./Events";

afterEach(() => {
  cleanup();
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

  it("muestra cupos, descripción nula y la fecha en hora de Bogotá", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaEventos()));
    render(<Events />);

    expect(await screen.findByRole("heading", { name: "Taller de bienestar" })).toBeTruthy();
    expect(screen.getByText("Descripción no disponible.")).toBeTruthy();
    expect(screen.getByText(/5 de 20 cupos ocupados · 15 disponibles/)).toBeTruthy();
    expect(screen.getByText("13 de diciembre de 2026 a las 10:00 a. m.")).toBeTruthy();
    expect(screen.queryByText(/participantes/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Inscripciones próximamente" }).hasAttribute("disabled")).toBe(true);
  });

  it("marca los eventos sin cupos y cancelados con texto", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaEventos([
      { ...eventoDePrueba, id: "43", cupos_ocupados: 20, cupos_restantes: 0 },
      { ...eventoDePrueba, id: "44", estado: "cancelado" },
    ])));
    render(<Events />);

    expect(await screen.findByRole("button", { name: "Sin cupos disponibles" })).toBeTruthy();
    expect(screen.getByText("Evento cancelado")).toBeTruthy();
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
