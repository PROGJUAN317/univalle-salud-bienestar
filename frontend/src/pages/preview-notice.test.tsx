// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { cleanup, render, screen } from "@testing-library/react";
import Welcome from "./Welcome";
import AdminPanel from "./admin/AdminPanel";
import Professionals from "./admin/Professionals";
import Appointments from "./citas/Appointments";
import Representation from "./citas/Representation";
import Schedule from "./citas/Schedule";
import ScheduleGrid from "./citas/ScheduleGrid";
import Events from "./eventos/Events";
import Login from "./Login";
import Register from "./Register";

vi.mock("@/auth/AuthContext", () => ({
  useUsuario: () => ({
    nombre_completo: "Ana Prueba",
    rol: "paciente",
  }),
  useAuth: () => ({
    iniciarSesion: vi.fn(),
    registrar: vi.fn(),
    sesionTerminada: false,
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const pantallasConDatosDeEjemplo = [
  ["Inicio", () => <Welcome setPage={vi.fn()} />],
  ["Panel administrativo", () => <AdminPanel setPage={vi.fn()} />],
  ["Eventos", () => <Events />],
] as const;

const pantallasParaAccesibilidad = [
  ...pantallasConDatosDeEjemplo,
  ["Gestión de eventos", () => <Events admin />],
  ["Profesionales", () => <Professionals />],
  ["Mis citas", () => <Appointments onReschedule={vi.fn()} />],
  ["Agendar cita", () => <Schedule role="paciente" onDone={vi.fn()} />],
  ["Cronograma semanal", () => <ScheduleGrid />],
] as const;

function simularCitasVacias() {
  vi.stubGlobal("fetch", vi.fn((entrada: RequestInfo | URL) => {
    const ruta = String(entrada);
    const cuerpo = ruta.startsWith("/api/citas")
      ? { datos: [], pagina: 1, limite: 50, total: 0 }
      : { profesionales: [] };
    return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: 200 }));
  }));
}

describe("aviso de vista previa", () => {
  it.each(pantallasConDatosDeEjemplo.filter(([nombre]) => nombre !== "Eventos"))(
    "%s indica que sus datos son de ejemplo",
    (_nombre, crearPantalla) => {
      render(crearPantalla());

      expect(
        screen.getByRole("note", { name: "Aviso de datos de ejemplo" }).textContent,
      ).toBe("Vista previa con datos de ejemplo");
    },
  );

  it("Agendar en representación informa que la función no está disponible", () => {
    render(<Representation />);

    expect(screen.getByText("Función no disponible")).toBeTruthy();
    expect(screen.getByRole("heading", {
      name: "El agendamiento en representación no está disponible",
    })).toBeTruthy();
    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
    expect(screen.queryByRole("button", { name: "Buscar" })).toBeNull();
  });

  it("Agendar cita conectada no muestra el aviso de vista previa", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ especialidades: [] }),
      { status: 200 },
    )));
    render(<Schedule role="paciente" onDone={vi.fn()} />);

    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
  });

  it("Mis citas conectada no muestra el aviso de vista previa", async () => {
    simularCitasVacias();
    render(<Appointments onReschedule={vi.fn()} />);

    expect(await screen.findByText("Cuando agendes una cita, aparecerá aquí.")).toBeTruthy();
    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
  });

  it("Cronograma semanal conectado no muestra el aviso de vista previa", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ citas: [] }),
      { status: 200 },
    )));
    render(<ScheduleGrid />);
    expect(await screen.findByText("Cronograma semanal")).toBeTruthy();
    expect(screen.queryByRole("note", { name: "Aviso de datos de ejemplo" })).toBeNull();
  });

  it("Eventos de comunidad no muestra aviso de vista previa", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ eventos: [] }),
      { status: 200 },
    )));
    render(<Events />);

    expect(await screen.findByRole("heading", { name: "Sin eventos" })).toBeTruthy();
    expect(screen.queryByRole("note", { name: "Aviso de datos de ejemplo" })).toBeNull();
  });

  it("Gestión de eventos conectada no muestra aviso ni datos de ejemplo", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ eventos: [] }),
      { status: 200 },
    )));
    render(<Events admin />);

    expect(await screen.findByRole("heading", { name: "Sin eventos" })).toBeTruthy();
    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
    expect(screen.queryByText("Pausa activa: muévete y respira")).toBeNull();
  });

  it.each(pantallasParaAccesibilidad.filter(([nombre]) => nombre !== "Eventos"))(
    "%s no tiene violaciones graves de accesibilidad",
    async (_nombre, crearPantalla) => {
      if (_nombre === "Agendar cita") {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
          JSON.stringify({ especialidades: [] }),
          { status: 200 },
        )));
      }
      if (_nombre === "Mis citas" || _nombre === "Profesionales") simularCitasVacias();
      if (_nombre === "Cronograma semanal") {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
          JSON.stringify({ citas: [] }),
          { status: 200 },
        )));
      }
      if (_nombre === "Gestión de eventos") {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
          JSON.stringify({ eventos: [] }),
          { status: 200 },
        )));
      }
      const { container } = render(crearPantalla());
      if (_nombre === "Mis citas") {
        await screen.findByText("Cuando agendes una cita, aparecerá aquí.");
      }
      if (_nombre === "Profesionales") {
        await screen.findByRole("heading", { name: "Sin profesionales" });
      }
      if (_nombre === "Gestión de eventos") {
        await screen.findByRole("heading", { name: "Sin eventos" });
      }
      const resultado = await axe(container);

      expect(
        resultado.violations.filter(
          ({ impact }) => impact === "serious" || impact === "critical",
        ),
      ).toEqual([]);
    },
  );

  it.each([
    ["Login", () => <Login onRegister={vi.fn()} />],
    ["Registro", () => <Register onBack={vi.fn()} onDone={vi.fn()} />],
  ])("%s no muestra el aviso de datos de ejemplo", (_nombre, crearPantalla) => {
    render(crearPantalla());

    expect(screen.queryByRole("note", { name: "Aviso de datos de ejemplo" })).toBeNull();
  });

  it("Profesionales conectada no muestra aviso, datos de ejemplo ni contraseñas", async () => {
    simularCitasVacias();
    render(<Professionals />);

    expect(await screen.findByRole("heading", { name: "Sin profesionales" })).toBeTruthy();
    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
    expect(screen.queryByText("Laura Mendoza")).toBeNull();
    expect(screen.queryByText(/contraseña/i)).toBeNull();
  });
});
