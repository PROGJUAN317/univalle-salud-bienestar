// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import AdminPanel from "./AdminPanel";

const metricas = {
  usuarios: {
    activos: 12, inactivos: 2,
    por_rol: { paciente: 8, profesional: 3, administrador: 1 },
    por_vinculo: { estudiante: 7, trabajador: 5 },
  },
  citas: { por_estado: { activa: 9, cancelada: 4 }, proximas: 4, proximas_por_especialidad: { psicologia: 3, odontologia: 1 } },
  eventos: { proximos: 6, cupos: 40, cupos_ocupados: 10 },
};

const responder = (cuerpo: unknown, status = 200, headers?: Record<string, string>) =>
  new Response(JSON.stringify(cuerpo), { status, headers });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const tarjeta = (nombre: string) => within(screen.getByText(nombre).closest("article")!);

describe("panel administrativo", () => {
  it("muestra las cifras del servidor y ningún aviso de datos de ejemplo", async () => {
    const fetch = vi.fn().mockResolvedValue(responder({ metricas }));
    vi.stubGlobal("fetch", fetch);
    const { container } = render(<AdminPanel setPage={vi.fn()} />);
    expect(screen.getByText("Cargando las cifras…")).toBeTruthy();

    await screen.findByText("Usuarios activos");
    expect(fetch.mock.calls.map(([ruta]) => ruta)).toEqual(["/api/metricas"]);
    expect(tarjeta("Usuarios activos").getByText("12")).toBeTruthy();
    expect(tarjeta("Citas próximas").getByText("4")).toBeTruthy();
    expect(tarjeta("Eventos próximos").getByText("6")).toBeTruthy();
    expect(tarjeta("Cupos ocupados").getByText("25 %")).toBeTruthy();
    expect(screen.getByText("Psicología").parentElement!.textContent).toBe("Psicología3");
    expect(screen.getByText("Pacientes").parentElement!.textContent).toBe("Pacientes8");
    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
    expect((await axe(container)).violations).toEqual([]);
  });

  it("límite: sin eventos próximos no divide por cero", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(responder({
      metricas: {
        ...metricas,
        citas: { ...metricas.citas, proximas: 0, proximas_por_especialidad: { psicologia: 0, odontologia: 0 } },
        eventos: { proximos: 0, cupos: 0, cupos_ocupados: 0 },
      },
    })));
    const { container } = render(<AdminPanel setPage={vi.fn()} />);
    await screen.findByText("Usuarios activos");
    expect(tarjeta("Cupos ocupados").getByText("0 %")).toBeTruthy();
    expect(container.textContent).not.toContain("NaN");
  });

  it("si falla conserva las acciones rápidas y permite reintentar", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(responder({ error: { codigo: "ERROR_INTERNO", mensaje: "Ocurrió un error inesperado." } }, 500))
      .mockResolvedValueOnce(responder({ metricas })));
    const setPage = vi.fn();
    render(<AdminPanel setPage={setPage} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Ocurrió un error inesperado.");
    fireEvent.click(screen.getByRole("button", { name: "Crear evento" }));
    expect(setPage).toHaveBeenCalledWith("admin-eventos");

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Usuarios activos")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
