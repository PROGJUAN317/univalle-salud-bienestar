// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import Login from "@/pages/Login";
import { onSesionExpirada } from "@/lib/api";
import type {
  CitaDetalle,
  DetalleCitaRespuesta,
  ListarCitasRespuesta,
  ProfesionalConsulta,
} from "@/lib/types";
import Appointments from "./Appointments";

const fetchSimulado = vi.fn<typeof fetch>();
const profesionales: ProfesionalConsulta[] = [
  { id: "12", nombre_completo: "Ana Prueba", especialidad: "psicologia" },
  { id: "24", nombre_completo: "Luis Odontólogo", especialidad: "odontologia" },
];

function crearCita(
  cambios: Omit<Partial<CitaDetalle>, "id" | "inicio" | "estado">
    & Pick<CitaDetalle, "id" | "inicio" | "estado">
): CitaDetalle {
  const { id, inicio, estado, ...otrosCambios } = cambios;
  return {
    id,
    paciente_id: 7,
    paciente_nombre: "Luis Paciente",
    profesional_id: "12",
    inicio,
    fin: "2026-12-10T17:00:00.000Z",
    motivo: "Consulta de seguimiento",
    estado,
    origen: "autogestion",
    creada_por_id: 7,
    cancelada_por_id: null,
    cancelada_en: null,
    motivo_cancelacion: null,
    creado_en: "2026-12-01T15:00:00.000Z",
    ...otrosCambios,
  };
}

function respuestaJson(cuerpo: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers });
}

function respuestaLista(
  citas: CitaDetalle[],
  pagina = 1,
  limite = 50,
  total = citas.length
): ListarCitasRespuesta {
  return { datos: citas, pagina, limite, total };
}

function configurarBackend({
  citas = [],
  profesionalesRespuesta = profesionales,
  errorLista,
  errorProfesionales,
  errorDetalle,
  errorCancelacion,
  errorReprogramacion,
  errorDisponibilidad,
  onLista,
  onDetalle,
  citaCancelada,
  citaReprogramada,
  horariosDisponibles = ["10:00", "11:00"],
  detalle,
}: {
  citas?: CitaDetalle[];
  profesionalesRespuesta?: ProfesionalConsulta[];
  errorLista?: { status: number; codigo: string; mensaje: string; retryAfter?: string };
  errorProfesionales?: { status: number; codigo: string; mensaje: string };
  errorDetalle?: { status: number; codigo: string; mensaje: string; retryAfter?: string };
  errorCancelacion?: { status: number; codigo: string; mensaje: string; retryAfter?: string };
  errorReprogramacion?: { status: number; codigo: string; mensaje: string; retryAfter?: string };
  errorDisponibilidad?: { status: number; codigo: string; mensaje: string; retryAfter?: string };
  onLista?: (pagina: number, limite: number) => ListarCitasRespuesta;
  onDetalle?: (id: string) => Response | Promise<Response>;
  citaCancelada?: CitaDetalle;
  citaReprogramada?: CitaDetalle;
  horariosDisponibles?: string[];
  detalle?: CitaDetalle;
} = {}) {
  fetchSimulado.mockImplementation(async (entrada, opciones) => {
    const ruta = String(entrada);
    if (ruta.startsWith("/api/citas?")) {
      const parametros = new URLSearchParams(ruta.split("?")[1]);
      const pagina = Number(parametros.get("pagina"));
      const limite = Number(parametros.get("limite"));
      if (errorLista) {
        return respuestaJson({ error: errorLista }, errorLista.status, errorLista.retryAfter
          ? { "Retry-After": errorLista.retryAfter }
          : undefined);
      }
      return respuestaJson(onLista?.(pagina, limite) ?? respuestaLista(citas, pagina, limite));
    }
    if (ruta.startsWith("/api/profesionales/") && ruta.includes("/disponibilidad?")) {
      if (errorDisponibilidad) {
        return respuestaJson({ error: errorDisponibilidad }, errorDisponibilidad.status,
          errorDisponibilidad.retryAfter ? { "Retry-After": errorDisponibilidad.retryAfter } : undefined);
      }
      const fecha = new URLSearchParams(ruta.split("?")[1]).get("fecha");
      return respuestaJson({ fecha, horarios: horariosDisponibles });
    }
    if (ruta.endsWith("/cancelacion") && opciones?.method === "POST") {
      if (errorCancelacion) {
        return respuestaJson({ error: errorCancelacion }, errorCancelacion.status,
          errorCancelacion.retryAfter ? { "Retry-After": errorCancelacion.retryAfter } : undefined);
      }
      return respuestaJson({ cita: citaCancelada ?? citas[0] }, 200);
    }
    if (ruta.endsWith("/reprogramar") && opciones?.method === "PATCH") {
      if (errorReprogramacion) {
        return respuestaJson({ error: errorReprogramacion }, errorReprogramacion.status,
          errorReprogramacion.retryAfter ? { "Retry-After": errorReprogramacion.retryAfter } : undefined);
      }
      return respuestaJson({ cita: citaReprogramada ?? citas[0] }, 200);
    }
    if (ruta === "/api/profesionales") {
      if (errorProfesionales) {
        return respuestaJson({ error: errorProfesionales }, errorProfesionales.status);
      }
      return respuestaJson({ profesionales: profesionalesRespuesta });
    }
    if (ruta.startsWith("/api/citas/")) {
      if (errorDetalle) {
        return respuestaJson({ error: errorDetalle }, errorDetalle.status, errorDetalle.retryAfter
          ? { "Retry-After": errorDetalle.retryAfter }
          : undefined);
      }
      const id = ruta.slice("/api/citas/".length);
      if (onDetalle) return onDetalle(id);
      return respuestaJson({ cita: detalle ?? citas[0] } satisfies DetalleCitaRespuesta);
    }
    return respuestaJson({
      error: { codigo: "RUTA_NO_ENCONTRADA", mensaje: "Ruta simulada no encontrada." },
    }, 404);
  });
}

function AgendaConSesion({ role = "paciente" }: { role?: "paciente" | "profesional" | "administrador" }) {
  const { sesionTerminada } = useAuth();
  return sesionTerminada ? <Login onRegister={vi.fn()} /> : <Appointments role={role} onReschedule={vi.fn()} />;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T14:00:00.000Z"));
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

describe("Appointments", () => {
  it("carga citas y profesionales en paralelo y presenta los datos en Bogotá", async () => {
    const cita = crearCita({ id: 101, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" });
    const resolverCitas: { actual?: (respuesta: Response) => void } = {};
    const resolverProfesionales: { actual?: (respuesta: Response) => void } = {};
    fetchSimulado.mockImplementation((entrada) => new Promise<Response>((resolve) => {
      if (String(entrada).startsWith("/api/citas?")) resolverCitas.actual = resolve;
      if (String(entrada) === "/api/profesionales") resolverProfesionales.actual = resolve;
    }));
    render(<Appointments onReschedule={vi.fn()} />);

    await waitFor(() => {
      expect(fetchSimulado.mock.calls.some(([ruta]) => String(ruta) === "/api/citas?pagina=1&limite=50")).toBe(true);
      expect(fetchSimulado.mock.calls.some(([ruta]) => String(ruta) === "/api/profesionales")).toBe(true);
    });
    const llamadaCitas = fetchSimulado.mock.invocationCallOrder.find((_orden, indice) => (
      String(fetchSimulado.mock.calls[indice][0]) === "/api/citas?pagina=1&limite=50"
    ));
    const llamadaProfesionales = fetchSimulado.mock.invocationCallOrder.find((_orden, indice) => (
      String(fetchSimulado.mock.calls[indice][0]) === "/api/profesionales"
    ));
    expect(llamadaCitas).toBeDefined();
    expect(llamadaProfesionales).toBeDefined();
    resolverCitas.actual?.(respuestaJson(respuestaLista([cita])));
    resolverProfesionales.actual?.(respuestaJson({ profesionales }));
    await screen.findByRole("heading", { name: "Ana Prueba" });
    expect(screen.getByText("Psicología")).toBeTruthy();
    expect(screen.getByText(/jueves, 10 de diciembre de 2026/i)).toBeTruthy();
    expect(document.querySelector(".appointment-card")?.textContent).toContain("11:00 – 12:00");
    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
    expect(screen.getByRole("button", { name: "Cancelar cita" })).toBeTruthy();
  });

  it.each(["error", "inactivo"] as const)(
    "muestra Profesional #24 sin bloquear la cita cuando el catálogo está %s",
    async (modo) => {
      const cita = crearCita({ id: 102, profesional_id: "24", inicio: "2026-12-10T16:00:00.000Z", estado: "activa" });
      configurarBackend({
        citas: [cita],
        profesionalesRespuesta: modo === "inactivo" ? [profesionales[0]] : profesionales,
        errorProfesionales: modo === "error"
          ? { status: 503, codigo: "SERVICIO_NO_DISPONIBLE", mensaje: "Catálogo no disponible." }
          : undefined,
      });
      render(<Appointments onReschedule={vi.fn()} />);

      expect(await screen.findByRole("heading", { name: "Profesional #24" })).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
    }
  );

  it("filtra citas activas futuras, activas pasadas y canceladas en las pestañas", async () => {
    configurarBackend({
      citas: [
        crearCita({ id: 201, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" }),
        crearCita({
          id: 202,
          inicio: "2026-12-10T13:00:00.000Z",
          fin: "2026-12-10T14:00:00.000Z",
          estado: "activa",
        }),
        crearCita({
          id: 203,
          inicio: "2026-12-10T17:00:00.000Z",
          estado: "cancelada",
          cancelada_por_id: 7,
          cancelada_en: "2026-12-02T15:00:00.000Z",
          motivo_cancelacion: "No puedo asistir.",
        }),
      ],
    });
    render(<Appointments onReschedule={vi.fn()} />);

    expect(await screen.findByRole("heading", { name: "Ana Prueba" })).toBeTruthy();
    expect(document.querySelector(".appointment-card")?.textContent).toContain("11:00 – 12:00");
    expect(document.querySelector(".appointment-card")?.textContent).not.toContain("08:00 – 09:00");
    fireEvent.click(screen.getByRole("tab", { name: /Historial/ }));
    expect(document.querySelector(".appointment-card")?.textContent).toContain("08:00 – 09:00");
    expect(document.querySelector(".appointment-card")?.textContent).not.toContain("11:00 – 12:00");
    fireEvent.click(screen.getByRole("tab", { name: /Canceladas/ }));
    expect(document.querySelector(".appointment-card")?.textContent).toContain("Cancelada");
    expect(document.querySelector(".appointment-card")?.textContent).not.toContain("10:00 – 11:00");
  });

  it("muestra el nombre del paciente al administrador, pero no lo repite al propio paciente", async () => {
    configurarBackend({ citas: [crearCita({ id: 1, inicio: "2026-12-12T16:00:00.000Z", estado: "activa" })] });
    const { unmount } = render(<Appointments onReschedule={vi.fn()} role="administrador" />);
    expect(await screen.findByText("Paciente: Luis Paciente")).toBeTruthy();
    unmount();

    render(<Appointments onReschedule={vi.fn()} />);
    await screen.findByRole("button", { name: "Ver detalles" });
    expect(screen.queryByText(/Luis Paciente/)).toBeNull();
  });

  it("distingue el listado totalmente vacío de una pestaña vacía", async () => {
    configurarBackend();
    const { rerender } = render(<Appointments onReschedule={vi.fn()} />);
    expect(await screen.findByText("Cuando agendes una cita, aparecerá aquí.")).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();

    configurarBackend({
      citas: [crearCita({ id: 301, inicio: "2026-12-10T13:00:00.000Z", estado: "activa" })],
    });
    cleanup();
    render(<Appointments onReschedule={vi.fn()} />);
    expect(await screen.findByRole("tab", { name: /Próximas/ })).toBeTruthy();
    expect(await screen.findByText("No hay citas próximas en esta página")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Historial/ }));
    expect(await screen.findByRole("heading", { name: "Ana Prueba" })).toBeTruthy();
  });

  it("avanza y retrocede páginas usando pagina y limite recibidos del servidor", async () => {
    configurarBackend({
      citas: [crearCita({ id: 401, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" })],
      onLista: (pagina, limite) => respuestaLista(
        [crearCita({ id: pagina, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" })],
        pagina,
        limite,
        101
      ),
    });

    render(<Appointments onReschedule={vi.fn()} />);
    expect(await screen.findByText("Página 1 de 3")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(await screen.findByText("Página 2 de 3")).toBeTruthy();
    expect(fetchSimulado.mock.calls.some(([ruta]) => String(ruta) === "/api/citas?pagina=2&limite=50")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }));
    expect(await screen.findByText("Página 1 de 3")).toBeTruthy();
    expect(fetchSimulado.mock.calls.some(([ruta]) => String(ruta) === "/api/citas?pagina=1&limite=50")).toBe(true);
  });

  it("valida el motivo y cancela la cita actualizando su estado y pestaña", async () => {
    const citaActiva = crearCita({ id: 450, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" });
    const citaCancelada = {
      ...citaActiva,
      estado: "cancelada" as const,
      cancelada_por_id: 7,
      cancelada_en: "2026-12-10T14:30:00.000Z",
      motivo_cancelacion: "No puedo asistir.",
    };
    configurarBackend({ citas: [citaActiva], citaCancelada });
    render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar cita" }));

    const dialog = await screen.findByRole("dialog", { name: "Cancelar cita" });
    const motivo = within(dialog).getByRole("textbox", { name: "Motivo de cancelación" });
    const confirmar = within(dialog).getByRole("button", { name: "Confirmar cancelación" });
    expect(within(dialog).getByText(/Ana Prueba/)).toBeTruthy();
    expect(confirmar.hasAttribute("disabled")).toBe(true);

    fireEvent.change(motivo, { target: { value: " ".repeat(501) } });
    expect(confirmar.hasAttribute("disabled")).toBe(true);
    fireEvent.change(motivo, { target: { value: "  No puedo asistir.  " } });
    expect(confirmar.hasAttribute("disabled")).toBe(false);
    fireEvent.click(confirmar);

    expect((await screen.findByRole("status")).textContent).toContain("La cita se canceló correctamente.");
    expect(screen.queryByRole("dialog", { name: "Cancelar cita" })).toBeNull();
    expect(screen.getByRole("tab", { name: /Canceladas/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Cancelada")).toBeTruthy();
    const solicitud = fetchSimulado.mock.calls.find(([ruta, opciones]) =>
      String(ruta) === "/api/citas/450/cancelacion" && opciones?.method === "POST");
    expect(solicitud).toBeTruthy();
    expect(JSON.parse(String(solicitud?.[1]?.body))).toEqual({ motivo: "No puedo asistir." });
  });

  it.each([
    { status: 400, codigo: "DATOS_INVALIDOS", mensaje: "El motivo no es válido." },
    { status: 403, codigo: "SIN_PERMISO", mensaje: "No tienes permiso para cancelar." },
    { status: 404, codigo: "CITA_NO_ENCONTRADA", mensaje: "La cita no existe." },
    { status: 409, codigo: "CITA_YA_CANCELADA", mensaje: "La cita ya estaba cancelada." },
    { status: 409, codigo: "CITA_YA_OCURRIO", mensaje: "La cita ya comenzó." },
    { status: 503, codigo: "BASE_DATOS_NO_DISPONIBLE", mensaje: "Servicio no disponible." },
    { status: 429, codigo: "LIMITE_DE_SOLICITUDES", mensaje: "Demasiadas solicitudes.", retryAfter: "30" },
  ])("conserva el motivo y muestra error de cancelación HTTP $status ($codigo)", async (error) => {
    configurarBackend({
      citas: [crearCita({ id: 451, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" })],
      errorCancelacion: error,
    });
    render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar cita" }));
    const dialog = await screen.findByRole("dialog", { name: "Cancelar cita" });
    const motivo = within(dialog).getByRole("textbox", { name: "Motivo de cancelación" });
    fireEvent.change(motivo, { target: { value: "  Motivo conservado  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar cancelación" }));

    expect((await within(dialog).findByRole("alert")).textContent).toContain(error.mensaje);
    expect((motivo as HTMLTextAreaElement).value).toBe("  Motivo conservado  ");
    expect(screen.getByRole("dialog", { name: "Cancelar cita" })).toBeTruthy();
    if (error.retryAfter) {
      expect(within(dialog).getByText("Podrás reintentar en 30 s.")).toBeTruthy();
      expect(within(dialog).getByRole("button", { name: "Confirmar cancelación" }).hasAttribute("disabled")).toBe(true);
    }
  });

  it("ante 401 al cancelar vuelve a Login con el manejo global de sesión", async () => {
    configurarBackend({
      citas: [crearCita({ id: 452, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" })],
      errorCancelacion: {
        status: 401,
        codigo: "SESION_EXPIRADA",
        mensaje: "Sesión no válida. Inicia sesión de nuevo.",
      },
    });
    render(<AuthProvider><AgendaConSesion /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar cita" }));
    const dialog = await screen.findByRole("dialog", { name: "Cancelar cita" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Motivo de cancelación" }), {
      target: { value: "No puedo asistir." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar cancelación" }));

    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
    expect(screen.getByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
  });

  it("no presenta violaciones graves o críticas de axe con el diálogo de cancelación abierto", async () => {
    configurarBackend({
      citas: [crearCita({ id: 453, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" })],
    });
    const { container } = render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar cita" }));
    await screen.findByRole("dialog", { name: "Cancelar cita" });
    const resultado = await axe(container);

    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

  it("consulta disponibilidad para la fecha elegida y explica el horario vigente reservado", async () => {
    configurarBackend({
      citas: [crearCita({ id: 460, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" })],
    });
    render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));

    const dialog = await screen.findByRole("dialog", { name: "Reprogramar cita" });
    expect(await within(dialog).findByText("El horario vigente ya está reservado para esta cita.")).toBeTruthy();
    expect(fetchSimulado.mock.calls.some(([ruta]) => (
      String(ruta) === "/api/profesionales/12/disponibilidad?fecha=2026-12-11"
    ))).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Nueva fecha"), {
      target: { value: "2026-12-12" },
    });
    expect(await within(dialog).findByRole("option", { name: "10:00" })).toBeTruthy();
    expect(fetchSimulado.mock.calls.some(([ruta]) => (
      String(ruta) === "/api/profesionales/12/disponibilidad?fecha=2026-12-12"
    ))).toBe(true);
  });

  it("muestra el estado vacío cuando no hay horarios disponibles", async () => {
    configurarBackend({
      citas: [crearCita({ id: 461, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" })],
      horariosDisponibles: [],
    });
    render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));

    expect(await screen.findByText("No hay franjas disponibles para esta fecha.")).toBeTruthy();
    expect(screen.queryByLabelText("Nuevo horario")).toBeNull();
  });

  it("envía PATCH con fecha y zona Bogotá, permite motivo vacío al paciente y actualiza la lista", async () => {
    const citaInicial = crearCita({ id: 462, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" });
    const citaNueva = { ...citaInicial, inicio: "2026-12-12T15:00:00.000Z", fin: "2026-12-12T16:00:00.000Z" };
    configurarBackend({ citas: [citaInicial], citaReprogramada: citaNueva });
    render(<Appointments role="paciente" onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));
    const dialog = await screen.findByRole("dialog", { name: "Reprogramar cita" });
    fireEvent.change(within(dialog).getByLabelText("Nueva fecha"), {
      target: { value: "2026-12-12" },
    });
    await within(dialog).findByRole("option", { name: "10:00" });
    fireEvent.change(within(dialog).getByLabelText("Nuevo horario"), { target: { value: "10:00" } });
    expect(within(dialog).getByRole("button", { name: "Confirmar reprogramación" }).hasAttribute("disabled")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar reprogramación" }));

    expect((await screen.findByRole("status")).textContent).toContain("La cita se reprogramó correctamente.");
    expect(document.querySelector(".appointment-card")?.textContent).toContain("10:00 – 11:00");
    expect(document.querySelector(".appointment-card")?.textContent).not.toContain("11:00 – 12:00");
    const solicitud = fetchSimulado.mock.calls.find(([ruta, opciones]) =>
      String(ruta) === "/api/citas/462/reprogramar" && opciones?.method === "PATCH");
    expect(solicitud).toBeTruthy();
    expect(JSON.parse(String(solicitud?.[1]?.body))).toEqual({
      inicio: "2026-12-12T10:00:00-05:00",
    });
  });

  it("exige motivo al profesional y lo recorta antes de enviar", async () => {
    const cita = crearCita({ id: 463, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" });
    configurarBackend({ citas: [cita], citaReprogramada: cita });
    render(<Appointments role="profesional" onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));
    const dialog = await screen.findByRole("dialog", { name: "Reprogramar cita" });
    fireEvent.change(within(dialog).getByLabelText("Nueva fecha"), {
      target: { value: "2026-12-12" },
    });
    await within(dialog).findByRole("option", { name: "10:00" });
    fireEvent.change(within(dialog).getByLabelText("Nuevo horario"), { target: { value: "10:00" } });
    const confirmar = within(dialog).getByRole("button", { name: "Confirmar reprogramación" });
    expect(confirmar.hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Motivo (obligatorio)"), {
      target: { value: "  Control de seguimiento  " },
    });
    expect(confirmar.hasAttribute("disabled")).toBe(false);
    fireEvent.click(confirmar);

    await screen.findByText("La cita se reprogramó correctamente.");
    const solicitud = fetchSimulado.mock.calls.find(([ruta, opciones]) =>
      String(ruta) === "/api/citas/463/reprogramar" && opciones?.method === "PATCH");
    expect(JSON.parse(String(solicitud?.[1]?.body))).toEqual({
      inicio: "2026-12-12T10:00:00-05:00",
      motivo: "Control de seguimiento",
    });
  });

  it.each([
    { status: 400, codigo: "DATOS_INVALIDOS", mensaje: "Datos de reprogramación inválidos." },
    { status: 400, codigo: "FRANJA_INVALIDA", mensaje: "La franja no es válida." },
    { status: 400, codigo: "FECHA_EN_EL_PASADO", mensaje: "La fecha ya pasó." },
    { status: 400, codigo: "MOTIVO_OBLIGATORIO", mensaje: "Escribe un motivo." },
    { status: 403, codigo: "SIN_PERMISO", mensaje: "No tienes permiso para reprogramar." },
    { status: 404, codigo: "CITA_NO_ENCONTRADA", mensaje: "La cita no existe." },
    { status: 404, codigo: "PROFESIONAL_NO_ENCONTRADO", mensaje: "El profesional no está activo." },
    { status: 409, codigo: "CONFLICTO_HORARIO", mensaje: "El horario se cruza." },
    { status: 409, codigo: "CITA_CANCELADA", mensaje: "La cita está cancelada." },
    { status: 409, codigo: "CITA_YA_OCURRIO", mensaje: "La cita ya comenzó." },
    { status: 503, codigo: "BASE_DATOS_NO_DISPONIBLE", mensaje: "Servicio no disponible." },
    { status: 429, codigo: "LIMITE_DE_SOLICITUDES", mensaje: "Demasiadas solicitudes.", retryAfter: "30" },
  ])("muestra error de reprogramación HTTP $status ($codigo) y conserva el formulario", async (error) => {
    configurarBackend({
      citas: [crearCita({ id: 464, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" })],
      errorReprogramacion: error,
    });
    render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));
    const dialog = await screen.findByRole("dialog", { name: "Reprogramar cita" });
    fireEvent.change(within(dialog).getByLabelText("Nueva fecha"), {
      target: { value: "2026-12-12" },
    });
    await within(dialog).findByRole("option", { name: "10:00" });
    fireEvent.change(within(dialog).getByLabelText("Nuevo horario"), { target: { value: "10:00" } });
    fireEvent.change(within(dialog).getByLabelText("Motivo (opcional)"), {
      target: { value: "Conservar este motivo" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar reprogramación" }));

    expect((await within(dialog).findByRole("alert")).textContent).toContain(error.mensaje);
    expect((within(dialog).getByLabelText("Nueva fecha") as HTMLInputElement).value).toBe("2026-12-12");
    expect((within(dialog).getByLabelText("Nuevo horario") as HTMLSelectElement).value).toBe("10:00");
    expect((within(dialog).getByLabelText("Motivo (opcional)") as HTMLTextAreaElement).value).toBe("Conservar este motivo");
    if (error.retryAfter) expect(within(dialog).getByText("Podrás reintentar en 30 s.")).toBeTruthy();
  });

  it("ante 401 al reprogramar vuelve a Login con el manejo global de sesión", async () => {
    configurarBackend({
      citas: [crearCita({ id: 465, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" })],
      errorReprogramacion: {
        status: 401,
        codigo: "SESION_EXPIRADA",
        mensaje: "Sesión no válida. Inicia sesión de nuevo.",
      },
    });
    render(<AuthProvider><AgendaConSesion /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));
    const dialog = await screen.findByRole("dialog", { name: "Reprogramar cita" });
    fireEvent.change(within(dialog).getByLabelText("Nueva fecha"), { target: { value: "2026-12-12" } });
    await within(dialog).findByRole("option", { name: "10:00" });
    fireEvent.change(within(dialog).getByLabelText("Nuevo horario"), { target: { value: "10:00" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar reprogramación" }));

    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
    expect(screen.getByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
  });

  it("muestra error del endpoint de disponibilidad y permite reintentar", async () => {
    configurarBackend({
      citas: [crearCita({ id: 466, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" })],
      errorDisponibilidad: {
        status: 503, codigo: "BASE_DATOS_NO_DISPONIBLE", mensaje: "No hay conexión.",
      },
    });
    render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));
    expect((await screen.findByRole("alert")).textContent).toContain("No hay conexión.");
    expect(screen.getByRole("button", { name: "Reintentar horarios" })).toBeTruthy();
  });

  it("no presenta violaciones graves o críticas de axe con el diálogo de reprogramación abierto", async () => {
    configurarBackend({
      citas: [crearCita({ id: 467, inicio: "2026-12-11T16:00:00.000Z", estado: "activa" })],
    });
    const { container } = render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));
    await screen.findByRole("dialog", { name: "Reprogramar cita" });
    await screen.findByRole("option", { name: "10:00" });
    const resultado = await axe(container);

    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

  it("carga los detalles completos de una cita cancelada con fecha y horas de Bogotá", async () => {
    const canceladaEn = "2026-12-02T15:30:00.000Z";
    const cita = crearCita({
      id: 501,
      inicio: "2026-12-10T16:00:00.000Z",
      estado: "cancelada",
      origen: "administrativa",
      motivo: "Control dental",
      cancelada_por_id: 9,
      cancelada_en: canceladaEn,
      motivo_cancelacion: "La persona no puede asistir.",
    });
    configurarBackend({ citas: [cita], detalle: cita });
    const { container } = render(<Appointments onReschedule={vi.fn()} />);
    await screen.findByRole("tab", { name: /Canceladas/ });
    fireEvent.click(screen.getByRole("tab", { name: /Canceladas/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Ver detalles" }));

    const dialog = await screen.findByRole("dialog", { name: "Detalles de la cita" });
    const normalizarFormato = (texto: string | null | undefined) =>
      (texto ?? "").toLowerCase()
        .replace(/[\u00a0\u202f\u200e\u200f]/g, " ")
        .replace(/[.,]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    const textoDetalle = (etiqueta: string) => {
      const termino = within(dialog).getByText(etiqueta, { selector: "dt" });
      return termino.parentElement?.querySelector("dd")?.textContent;
    };
    expect(fetchSimulado.mock.calls.some(([ruta]) => String(ruta) === "/api/citas/501")).toBe(true);
    // El diálogo abre antes de que lleguen los datos: hay que esperarlos.
    expect(await within(dialog).findByText("Ana Prueba")).toBeTruthy();
    expect(within(dialog).getByText("Psicología")).toBeTruthy();
    expect(within(dialog).getByText("Control dental")).toBeTruthy();
    expect(within(dialog).getByText("Administrativa")).toBeTruthy();
    expect(within(dialog).getByText("Cancelada")).toBeTruthy();
    expect(normalizarFormato(textoDetalle("Fecha"))).toContain("jueves 10 de diciembre de 2026");
    expect(normalizarFormato(textoDetalle("Horario (Bogotá)"))).toMatch(/11:00\D+12:00/);
    expect(normalizarFormato(textoDetalle("Creada")))
      .toMatch(/1 de diciembre de 2026\D+10:00(?:\s*a\s*m)?/);
    expect(normalizarFormato(textoDetalle("Fecha de cancelación")))
      .toMatch(/2 de diciembre de 2026\D+10:30(?:\s*a\s*m)?/);
    expect(within(dialog).getByText("La persona no puede asistir.")).toBeTruthy();
    const resultado = await axe(container);
    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

  it("muestra la carga del detalle mientras espera la respuesta", async () => {
    let resolver: ((respuesta: Response) => void) | undefined;
    configurarBackend({
      citas: [crearCita({ id: 502, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" })],
      onDetalle: () => new Promise((resolve) => { resolver = resolve; }),
    });
    render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver detalles" }));

    expect(screen.getByRole("status").textContent).toBe("Cargando detalles…");
    resolver?.(respuestaJson({
      cita: crearCita({ id: 502, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" }),
    }));
    expect(await screen.findByText("Consulta de seguimiento")).toBeTruthy();
  });

  it.each([
    { status: 400, codigo: "DATOS_INVALIDOS", mensaje: "El identificador no es válido." },
    { status: 403, codigo: "SIN_PERMISO", mensaje: "No tienes permiso para consultar esta cita." },
    { status: 404, codigo: "CITA_NO_ENCONTRADA", mensaje: "La cita indicada no existe." },
  ])("muestra el error $status del detalle y permite reintentar", async ({ status, codigo, mensaje }) => {
    configurarBackend({
      citas: [crearCita({ id: 503, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" })],
      errorDetalle: { status, codigo, mensaje },
    });
    render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver detalles" }));
    expect((await screen.findByRole("alert")).textContent).toContain(mensaje);

    configurarBackend({
      citas: [crearCita({ id: 503, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" })],
    });
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Consulta de seguimiento")).toBeTruthy();
  });

  it("ante 401 al cargar el detalle vuelve a Login con el mensaje contractual", async () => {
    configurarBackend({
      citas: [crearCita({ id: 504, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" })],
      errorDetalle: {
        status: 401,
        codigo: "SESION_EXPIRADA",
        mensaje: "Sesión no válida. Inicia sesión de nuevo.",
      },
    });
    render(<AuthProvider><AgendaConSesion /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Ver detalles" }));

    expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
  });

  it.each([
    { retryAfter: "30", temporizador: true },
    { retryAfter: undefined, temporizador: false },
  ])("maneja 429 del detalle con Retry-After disponible: $temporizador", async ({ retryAfter, temporizador }) => {
    configurarBackend({
      citas: [crearCita({ id: 505, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" })],
      errorDetalle: {
        status: 429,
        codigo: "LIMITE_DE_SOLICITUDES",
        mensaje: "Demasiadas consultas de detalle.",
        retryAfter,
      },
    });
    render(<Appointments onReschedule={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver detalles" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Demasiadas consultas de detalle.");
    if (temporizador) {
      expect(screen.getByRole("status").textContent).toContain("Podrás reintentar en 30 s.");
      expect(screen.getByRole("button", { name: "Reintentar" }).hasAttribute("disabled")).toBe(true);
    } else {
      expect(screen.queryByText(/Podrás reintentar en/)).toBeNull();
      expect(screen.getByRole("button", { name: "Reintentar" }).hasAttribute("disabled")).toBe(false);
    }
  });

  it.each([
    { status: 400, codigo: "DATOS_INVALIDOS", mensaje: "Los filtros no son válidos." },
    { status: 403, codigo: "SIN_PERMISO", mensaje: "No tienes permiso para consultar citas." },
    { status: 404, codigo: "CITA_NO_ENCONTRADA", mensaje: "No se encontró el recurso solicitado." },
  ])("muestra error HTTP $status y permite reintentar", async ({ status, codigo, mensaje }) => {
    configurarBackend({ errorLista: { status, codigo, mensaje } });
    render(<Appointments onReschedule={vi.fn()} />);
    expect((await screen.findByRole("alert")).textContent).toContain(mensaje);

    configurarBackend();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Todavía no tienes citas")).toBeTruthy();
  });

  it("ante 401 devuelve a Login con el mensaje contractual de sesión terminada", async () => {
    configurarBackend({
      errorLista: {
        status: 401,
        codigo: "SESION_EXPIRADA",
        mensaje: "Sesión no válida. Inicia sesión de nuevo.",
      },
    });
    render(<AuthProvider><AgendaConSesion /></AuthProvider>);

    expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
  });

  it.each([
    { retryAfter: "30", temporizador: true },
    { retryAfter: undefined, temporizador: false },
  ])("maneja 429 con Retry-After disponible: $temporizador", async ({ retryAfter, temporizador }) => {
    configurarBackend({
      errorLista: {
        status: 429,
        codigo: "LIMITE_DE_SOLICITUDES",
        mensaje: "Demasiadas solicitudes.",
        retryAfter,
      },
    });
    render(<Appointments onReschedule={vi.fn()} />);

    expect((await screen.findByRole("alert")).textContent).toContain("Demasiadas solicitudes.");
    if (temporizador) {
      expect(screen.getByRole("status").textContent).toContain("Podrás reintentar en 30 s.");
      expect(screen.getByRole("button", { name: "Reintentar" }).hasAttribute("disabled")).toBe(true);
    } else {
      expect(screen.queryByText(/Podrás reintentar en/)).toBeNull();
      expect(screen.getByRole("button", { name: "Reintentar" }).hasAttribute("disabled")).toBe(false);
    }
  });

  it("no presenta violaciones graves o críticas de axe en la lista cargada", async () => {
    configurarBackend({
      citas: [crearCita({ id: 701, inicio: "2026-12-10T16:00:00.000Z", estado: "activa" })],
    });
    const { container } = render(<Appointments onReschedule={vi.fn()} />);
    await screen.findByRole("heading", { name: "Ana Prueba" });
    const resultado = await axe(container);

    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });
});
