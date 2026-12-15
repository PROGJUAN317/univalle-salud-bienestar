// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import ScheduleGrid from "./ScheduleGrid";

const cita = {
  id: 21, paciente_id: 42, paciente_nombre: "Ana Prueba", profesional_id: "8", inicio: "2026-12-10T16:00:00.000Z",
  fin: "2026-12-10T17:00:00.000Z", motivo: "Orientación", estado: "activa", origen: "autogestion", creada_por_id: 42,
  cancelada_por_id: null, cancelada_en: null, motivo_cancelacion: null, creado_en: "2026-12-01T15:00:00.000Z",
};
let citas: unknown[];

beforeEach(() => {
  citas = [cita];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T14:00:00.000Z"));
  vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL) => {
    const ruta = String(entrada);
    return new Response(JSON.stringify(
      ruta.includes("/cronograma") ? { citas }
        : ruta.includes("/disponibilidad") ? { horarios: ["10:00", "14:00"] }
          : { cita: ruta.endsWith("/cancelacion") ? { ...cita, estado: "cancelada" } : cita },
    ));
  }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("cronograma accesible", () => {
  it("cada cita dice su día y su hora, y el día actual se indica con texto", async () => {
    const { container } = render(<ScheduleGrid />);
    const boton = await screen.findByRole("button", { name: /Ana Prueba/ });
    expect(boton.textContent).toContain("jueves, 10 de diciembre, 11:00");
    expect(container.querySelector('[aria-current="date"]')?.textContent).toContain("Hoy");
    expect(screen.getByRole("region", { name: "Citas de la semana" }).tabIndex).toBe(0);
    expect((await axe(container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  });

  it("lleva el foco al detalle y lo devuelve a la cita al cerrar", async () => {
    render(<ScheduleGrid />);
    const boton = await screen.findByRole("button", { name: /Ana Prueba/ });
    fireEvent.click(boton);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Detalle de cita" }));
    await screen.findByText("Autogestión");

    fireEvent.click(screen.getByRole("button", { name: "Cerrar detalles de la cita" }));
    expect(document.activeElement).toBe(boton);
  });

  it("al reprogramar informa las horas libres de ese día", async () => {
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Ana Prueba/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));
    const ayuda = await screen.findByText("Horas libres ese día: 10:00, 14:00.");
    expect(screen.getByLabelText("Nueva hora de inicio (Bogotá)").getAttribute("aria-describedby")).toBe(ayuda.id);
  });

  it("tras cancelar conserva el detalle y el foco mientras se recarga la semana", async () => {
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Ana Prueba/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar cita" }));
    fireEvent.change(screen.getByLabelText("Motivo de cancelación"), { target: { value: "No podré asistir" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));
    expect((await screen.findByRole("status")).textContent).toBe("La cita fue cancelada.");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Detalle de cita" }));
  });

  it("avisa cuando la semana no tiene citas", async () => {
    citas = [];
    render(<ScheduleGrid />);
    expect(await screen.findByText("No hay citas esta semana.")).toBeTruthy();
  });
});
