// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import Bitacora from "./Bitacora";

const registro = {
  id: "5", ocurrido_en: "2026-12-12T23:30:00.000Z", accion: "usuario.cambiar_rol", entidad: "usuario", entidad_id: "7",
  origen: "administrativa", actor_id: "1", actor_nombre: "Admin Prueba", titular_id: "7", titular_nombre: "Ana Prueba",
};

let respuesta: { status: number; cuerpo: unknown; cabeceras?: Record<string, string> };
let rutas: string[];

const pagina = (registros: unknown[], total = registros.length) =>
  ({ status: 200, cuerpo: { registros, pagina: 1, limite: 20, total } });

beforeEach(() => {
  rutas = [];
  respuesta = pagina([registro]);
  vi.stubGlobal("fetch", vi.fn(async (ruta: RequestInfo | URL) => {
    rutas.push(String(ruta));
    return new Response(JSON.stringify(respuesta.cuerpo), { status: respuesta.status, headers: respuesta.cabeceras });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("bitácora", () => {
  it("muestra quién hizo qué, sobre quién y la hora de Bogotá", async () => {
    const { container } = render(<Bitacora />);
    expect(screen.getByText("Cargando los registros…")).toBeTruthy();
    const fila = (await screen.findByText("Admin Prueba")).closest("tr")!;
    expect(within(fila).getByText("Cambio de rol")).toBeTruthy();
    expect(within(fila).getByText("Ana Prueba")).toBeTruthy();
    expect(within(fila).getByText("Administrativa")).toBeTruthy();
    expect(fila.querySelector("time")!.textContent).toMatch(/12.*dic.*2026.*6:30/);
    expect(rutas).toEqual(["/api/auditoria?pagina=1&limite=20"]);
    expect((await axe(container)).violations).toEqual([]);
  });

  it("nombra las operaciones de citas, eventos e inscripciones", async () => {
    respuesta = pagina([
      { ...registro, id: "8", accion: "cita.agendar", entidad: "cita" },
      { ...registro, id: "7", accion: "evento.cancelar", entidad: "evento", titular_id: null, titular_nombre: null },
      { ...registro, id: "6", accion: "inscripcion.crear", entidad: "inscripcion" },
    ]);
    render(<Bitacora />);
    const tabla = await screen.findByRole("table");
    expect(within(tabla).getByText("Cita agendada")).toBeTruthy();
    expect(within(tabla).getByText("Inscripción creada")).toBeTruthy();
    const evento = within(tabla).getByText("Evento cancelado").closest("tr")!;
    expect(within(evento).getByText("No aplica")).toBeTruthy();
  });

  it("identifica por número a quien ya no tiene cuenta", async () => {
    respuesta = pagina([{ ...registro, actor_nombre: null, titular_id: null, titular_nombre: null }]);
    render(<Bitacora />);
    expect(await screen.findByText("Cuenta n.º 1")).toBeTruthy();
    expect(screen.getByText("No aplica")).toBeTruthy();
  });

  it("filtra por acción y fechas, y vuelve a la primera página", async () => {
    respuesta = pagina([registro], 45);
    render(<Bitacora />);
    expect(await screen.findByText("Página 1 de 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(await screen.findByText("Página 2 de 3")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Acción"), { target: { value: "profesional.crear" } });
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-12" } });
    expect(rutas).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(await screen.findByText("Página 1 de 3")).toBeTruthy();
    expect(rutas.slice(1)).toEqual([
      "/api/auditoria?pagina=2&limite=20",
      "/api/auditoria?pagina=1&limite=20&accion=profesional.crear&desde=2026-12-01&hasta=2026-12-12",
    ]);
  });

  it("rechaza un rango invertido sin llamar al servidor; el mismo día sí se acepta", async () => {
    render(<Bitacora />);
    await screen.findByText("Admin Prueba");
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-12" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-12-11" } });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(screen.getByRole("alert").textContent).toBe("Debe ser igual o posterior a la fecha inicial.");
    expect(rutas).toHaveLength(1);

    fireEvent.change(screen.getByLabelText(/^Hasta/), { target: { value: "2026-12-12" } });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    expect(await screen.findByText("Admin Prueba")).toBeTruthy();
    expect(rutas[1]).toContain("desde=2026-12-12&hasta=2026-12-12");
  });

  it("explica cuando no hay registros", async () => {
    respuesta = pagina([]);
    render(<Bitacora />);
    expect(await screen.findByText("No hay registros con estos filtros.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("muestra el error con la espera y permite reintentar", async () => {
    respuesta = {
      status: 429, cabeceras: { "Retry-After": "30" },
      cuerpo: { error: { codigo: "LIMITE_DE_SOLICITUDES", mensaje: "Has enviado demasiadas solicitudes." } },
    };
    render(<Bitacora />);
    expect((await screen.findByRole("alert")).textContent).toContain("30 segundos");
    respuesta = pagina([registro]);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Admin Prueba")).toBeTruthy();
  });
});
