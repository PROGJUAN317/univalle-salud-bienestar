// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Representation from "./Representation";

const ana = { id: "7", nombre_completo: "Ana Prueba", tipo_documento: "CC", numero_documento: "900123" };
let cuerpoEnviado: unknown;
let respuestaCita: () => Response;

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T02:00:00.000Z"));
  cuerpoEnviado = undefined;
  respuestaCita = () => json({ cita: { id: "99" } }, 201);
  vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL, opciones?: RequestInit) => {
    const ruta = String(entrada);
    if (ruta.startsWith("/api/usuarios?")) return json({ usuarios: [ana] });
    if (ruta === "/api/especialidades") return json({ especialidades: ["psicologia"] });
    if (ruta.includes("/disponibilidad?")) return json({ fecha: "2026-12-09", horarios: ["10:00"] });
    if (ruta.startsWith("/api/profesionales?")) {
      return json({ profesionales: [{ id: "12", nombre_completo: "Laura Gómez", especialidad: "psicologia" }] });
    }
    cuerpoEnviado = JSON.parse(String(opciones?.body));
    return respuestaCita();
  }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function elegirPersona(onVerCitas = vi.fn()) {
  const vista = render(<Representation onVerCitas={onVerCitas} />);
  fireEvent.change(screen.getByLabelText(/^Número de documento/), { target: { value: "900123" } });
  fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
  fireEvent.click(await screen.findByRole("button", { name: /^Agendar para Ana Prueba/ }));
  return vista;
}

async function confirmar() {
  const continuar = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(await screen.findByRole("button", { name: /Psicología/ }));
  continuar();
  fireEvent.click(await screen.findByRole("button", { name: "Laura Gómez" }));
  continuar();
  fireEvent.click(screen.getByRole("button", { name: /^miércoles, 9 de diciembre de 2026$/ }));
  continuar();
  fireEvent.click(await screen.findByRole("button", { name: /10:00/ }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar cita" }));
}

describe("agendar por alguien", () => {
  it("agenda a nombre de la persona encontrada y confirma el resultado", async () => {
    const onVerCitas = vi.fn();
    await elegirPersona(onVerCitas);
    const aviso = screen.getByText(/Agendas a nombre de/).closest(".acting-note");
    expect(aviso?.textContent).toContain("Ana Prueba (CC · 900123)");
    expect(document.activeElement).toBe(aviso);

    await confirmar();
    expect(await screen.findByRole("heading", { name: "La cita quedó a nombre de Ana Prueba" })).toBeTruthy();
    expect(cuerpoEnviado).toEqual({ titular_id: "7", profesional_id: "12", inicio: "2026-12-09T10:00:00-05:00" });
    fireEvent.click(screen.getByRole("button", { name: "Ver citas" }));
    expect(onVerCitas).toHaveBeenCalledTimes(1);
  });

  it("muestra el rechazo del servidor sin dar la cita por agendada", async () => {
    respuestaCita = () => json({ error: { codigo: "TITULAR_ES_PROFESIONAL", mensaje: "No puede ser su propio paciente." } }, 409);
    await elegirPersona();
    await confirmar();
    expect(await screen.findByText("No puede ser su propio paciente.")).toBeTruthy();
    expect(screen.queryByText(/La cita quedó/)).toBeNull();
  });

  it("«Cambiar persona» vuelve a la búsqueda", async () => {
    await elegirPersona();
    fireEvent.click(screen.getByRole("button", { name: "Cambiar persona" }));
    expect(screen.getByRole("heading", { name: "¿Para quién es la cita?" })).toBeTruthy();
    expect(screen.queryByText(/Agendas a nombre de/)).toBeNull();
  });

  it("no tiene violaciones graves de accesibilidad con la persona elegida", async () => {
    const { container } = await elegirPersona();
    await screen.findByRole("button", { name: /Psicología/ });
    const { violations } = await axe(container, { rules: { "color-contrast": { enabled: false } } });
    expect(violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });
});
