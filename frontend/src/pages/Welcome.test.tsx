// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import Welcome from "./Welcome";

const usuario = { id: "1", nombre_completo: "Ana Prueba", rol: "paciente" };
vi.mock("@/auth/AuthContext", () => ({ useUsuario: () => usuario }));

const cita = (id: number, inicio: string, extra = {}) => ({
  id, paciente_id: 1, paciente_nombre: "Ana Prueba", profesional_id: "8", inicio,
  fin: new Date(Date.parse(inicio) + 3_600_000).toISOString(), motivo: null, estado: "activa", origen: "autogestion",
  creada_por_id: 1, cancelada_por_id: null, cancelada_en: null, motivo_cancelacion: null, creado_en: inicio, ...extra,
});

function simular(citas: unknown[] | Response) {
  const fetchSimulado = vi.fn((entrada: RequestInfo | URL) => Promise.resolve(
    String(entrada).includes("/profesionales")
      ? new Response(JSON.stringify({ profesionales: [{ id: "8", nombre_completo: "Carla Ruiz", especialidad: "odontologia" }] }))
      : citas instanceof Response ? citas.clone()
        : new Response(JSON.stringify({ datos: citas, pagina: 1, limite: 100, total: citas.length })),
  ));
  vi.stubGlobal("fetch", fetchSimulado);
  return fetchSimulado;
}

beforeEach(() => {
  usuario.rol = "paciente";
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T20:00:00-05:00"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Inicio con datos reales", () => {
  it("muestra la próxima cita activa con fecha y hora de Bogotá", async () => {
    const fetchSimulado = simular([
      cita(1, "2026-12-11T16:00:00.000Z"),
      cita(2, "2026-12-14T15:00:00.000Z", { estado: "cancelada" }),
      cita(3, "2026-12-16T16:00:00.000Z"),
    ]);
    const { container } = render(<Welcome setPage={vi.fn()} />);

    const tarjeta = await screen.findByRole("article", { name: "Cita con Carla Ruiz" });
    expect(tarjeta.textContent).toContain("Odontología");
    expect(tarjeta.textContent).toContain("16 de diciembre, 11:00");
    expect(String(fetchSimulado.mock.calls[0][0])).toBe("/api/citas?desde=2026-12-11T05%3A00%3A00.000Z&limite=100");
    expect((await axe(container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  });

  it("sin citas próximas propone agendar", async () => {
    simular([]);
    const setPage = vi.fn();
    render(<Welcome setPage={setPage} />);
    expect(await screen.findByRole("heading", { name: "No tienes citas próximas" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Agendar cita" }));
    expect(setPage).toHaveBeenCalledWith("agendar");
  });

  it("muestra el error y permite reintentar sin bloquear los accesos rápidos", async () => {
    const fetchSimulado = simular(new Response(JSON.stringify({ error: { codigo: "X", mensaje: "Servicio no disponible." } }), { status: 503 }));
    render(<Welcome setPage={vi.fn()} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Servicio no disponible.");
    expect(screen.getByRole("button", { name: /Agendar una cita/ })).toBeTruthy();
    const antes = fetchSimulado.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(fetchSimulado.mock.calls.length).toBe(antes + 1);
  });

  it("cuenta para el profesional solo las citas activas de hoy que atiende", async () => {
    usuario.rol = "profesional";
    simular([
      cita(1, "2026-12-11T16:00:00.000Z", { paciente_id: 5 }),
      cita(2, "2026-12-11T17:00:00.000Z", { paciente_id: 6, estado: "cancelada" }),
      cita(3, "2026-12-11T18:00:00.000Z"),
      cita(4, "2026-12-12T16:00:00.000Z", { paciente_id: 7, paciente_nombre: "Luis Gómez" }),
    ]);
    render(<Welcome setPage={vi.fn()} />);
    expect(await screen.findByText("Tienes 1 cita programada para hoy.")).toBeTruthy();
    expect(screen.getByRole("article", { name: "Cita con Luis Gómez" })).toBeTruthy();
  });
});
