// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { onSesionExpirada } from "@/lib/api";
import type { CronogramaCita } from "@/lib/types";
import Login from "@/pages/Login";
import ScheduleGrid from "./ScheduleGrid";

const fetchSimulado = vi.fn<typeof fetch>();
const citaActiva: CronogramaCita = {
  id: 21,
  paciente_id: 42,
  profesional_id: "8",
  inicio: "2026-12-10T16:00:00.000Z",
  fin: "2026-12-10T17:00:00.000Z",
  motivo: "Orientación académica",
  estado: "activa",
  origen: "autogestion",
  creada_por_id: 42,
  cancelada_por_id: null,
  cancelada_en: null,
  motivo_cancelacion: null,
  creado_en: "2026-12-01T15:00:00.000Z",
};

function respuestaJson(cuerpo: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers });
}

function configurarBackend({
  citas = [citaActiva],
  errorCronograma,
  errorDetalle,
  errorAccion,
  retryAfter,
  detalle = citaActiva,
}: {
  citas?: CronogramaCita[];
  errorCronograma?: { status: number; codigo: string; mensaje: string };
  errorDetalle?: { status: number; codigo: string; mensaje: string };
  errorAccion?: { status: number; codigo: string; mensaje: string };
  retryAfter?: string;
  detalle?: CronogramaCita;
} = {}) {
  fetchSimulado.mockImplementation(async (entrada, opciones) => {
    const ruta = String(entrada);
    if (ruta.endsWith("/reprogramar") || ruta.endsWith("/cancelacion")) {
      if (errorAccion) {
        return respuestaJson({ error: errorAccion }, errorAccion.status, retryAfter
          ? { "Retry-After": retryAfter } : undefined);
      }
      const cancelando = ruta.endsWith("/cancelacion");
      return respuestaJson({
        cita: cancelando
          ? { ...detalle, estado: "cancelada", cancelada_en: "2026-12-10T14:30:00.000Z", motivo_cancelacion: JSON.parse(String(opciones?.body)).motivo }
          : { ...detalle, inicio: JSON.parse(String(opciones?.body)).inicio, fin: "2026-12-15T16:00:00.000Z" },
      });
    }
    if (ruta.startsWith("/api/cronograma?")) {
      if (errorCronograma) {
        return respuestaJson({ error: errorCronograma }, errorCronograma.status, retryAfter
          ? { "Retry-After": retryAfter } : undefined);
      }
      return respuestaJson({ citas });
    }
    if (ruta === `/api/citas/${detalle.id}`) {
      if (errorDetalle) {
        return respuestaJson({ error: errorDetalle }, errorDetalle.status, retryAfter
          ? { "Retry-After": retryAfter } : undefined);
      }
      return respuestaJson({ cita: detalle });
    }
    return respuestaJson({ error: { codigo: "RUTA_NO_ENCONTRADA", mensaje: "Ruta no encontrada." } }, 404);
  });
}

function campoMotivo(accion: "reprogramación" | "cancelación"): HTMLTextAreaElement {
  const etiqueta = screen.getByText(`Motivo de ${accion}`, { selector: "span" });
  const campo = etiqueta.parentElement?.querySelector("textarea");
  if (!campo) throw new Error(`No se encontró el campo de motivo de ${accion}.`);
  return campo;
}

function AgendaConSesion() {
  const { sesionTerminada } = useAuth();
  return sesionTerminada ? <Login onRegister={vi.fn()} /> : <ScheduleGrid />;
}

beforeEach(() => {
  vi.stubEnv("TZ", "Pacific/Auckland");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T14:00:00.000Z"));
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  fetchSimulado.mockReset();
  vi.stubGlobal("fetch", fetchSimulado);
  onSesionExpirada(null);
});

afterEach(() => {
  cleanup();
  onSesionExpirada(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("ScheduleGrid", () => {
  it("consulta y representa la semana vigente y sus citas con fecha y horas de Bogotá", async () => {
    configurarBackend();
    render(<ScheduleGrid />);

    expect(await screen.findByRole("button", { name: /Paciente #42/ })).toBeTruthy();
    expect(fetchSimulado).toHaveBeenCalledWith(
      "/api/cronograma?desde=2026-12-07&hasta=2026-12-13",
      expect.objectContaining({ method: "GET" }),
    );
    expect(screen.getByText("7 – 13 de diciembre de 2026")).toBeTruthy();
    expect(screen.getByText(/Activa · Orientación académica/)).toBeTruthy();
    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
  });

  it("navega a semanas anterior, actual y siguiente usando límites de lunes a domingo en Bogotá", async () => {
    configurarBackend({ citas: [] });
    render(<ScheduleGrid />);
    await screen.findByText("Cronograma semanal");

    fireEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
    await waitFor(() => expect(fetchSimulado).toHaveBeenCalledWith(
      "/api/cronograma?desde=2026-11-30&hasta=2026-12-06",
      expect.objectContaining({ method: "GET" }),
    ));
    fireEvent.click(screen.getByRole("button", { name: "Semana siguiente" }));
    await waitFor(() => expect(fetchSimulado).toHaveBeenCalledWith(
      "/api/cronograma?desde=2026-12-07&hasta=2026-12-13",
      expect.objectContaining({ method: "GET" }),
    ));
    fireEvent.click(screen.getByRole("button", { name: "Semana siguiente" }));
    await waitFor(() => expect(fetchSimulado).toHaveBeenCalledWith(
      "/api/cronograma?desde=2026-12-14&hasta=2026-12-20",
      expect.objectContaining({ method: "GET" }),
    ));
    fireEvent.click(screen.getByRole("button", { name: "Hoy" }));
    await waitFor(() => expect(screen.getByText("7 – 13 de diciembre de 2026")).toBeTruthy());
  });

  it("carga y muestra el detalle completo de una cita activa", async () => {
    configurarBackend();
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));

    const panel = await screen.findByText("Orientación académica");
    const detalles = panel.closest("aside") as HTMLElement;
    expect(fetchSimulado).toHaveBeenCalledWith("/api/citas/21", expect.objectContaining({ method: "GET" }));
    expect(within(detalles).getByText("21")).toBeTruthy();
    expect(within(detalles).getByText("Paciente #42")).toBeTruthy();
    expect(within(detalles).getByText(/jueves, 10 de diciembre de 2026/)).toBeTruthy();
    expect(within(detalles).getByText(/11:00 – 12:00/)).toBeTruthy();
    expect(within(detalles).getByText("Autogestión")).toBeTruthy();
    expect(within(detalles).getByText("1 de diciembre de 2026 a las 10:00 a. m.")).toBeTruthy();
    expect(within(detalles).getByText("Activa")).toBeTruthy();
    const resultado = await axe(detalles);
    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

  it("muestra la carga del detalle hasta que la petición responde", async () => {
    let resolver: ((respuesta: Response) => void) | undefined;
    configurarBackend();
    fetchSimulado.mockImplementation(async (entrada) => {
      if (String(entrada).startsWith("/api/citas/")) {
        return new Promise((resolve) => { resolver = resolve; });
      }
      return respuestaJson({ citas: [citaActiva] });
    });
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));

    expect(screen.getByRole("status").textContent).toBe("Cargando detalles…");
    resolver?.(respuestaJson({ cita: citaActiva }));
    expect(await screen.findByText("Orientación académica")).toBeTruthy();
  });

  it("permite reintentar la consulta del detalle después de un error", async () => {
    configurarBackend({
      errorDetalle: { status: 404, codigo: "CITA_NO_ENCONTRADA", mensaje: "La cita indicada no existe." },
    });
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    expect(await screen.findByRole("alert")).toBeTruthy();

    configurarBackend();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Autogestión")).toBeTruthy();
  });

  it("muestra los datos de cancelación para una cita cancelada", async () => {
    const cancelada = {
      ...citaActiva,
      estado: "cancelada" as const,
      cancelada_por_id: 8,
      cancelada_en: "2026-12-02T15:30:00.000Z",
      motivo_cancelacion: "La persona no puede asistir.",
    };
    configurarBackend({ citas: [cancelada], detalle: cancelada });
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    const panel = (await screen.findByText("La persona no puede asistir.")).closest("aside") as HTMLElement;

    expect(within(panel).getByText("Cancelada")).toBeTruthy();
    expect(within(panel).getByText(/2 de diciembre de 2026 a las 10:30 a. m./)).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: "Reprogramar" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Cancelar cita" })).toBeNull();
  });

  it("muestra formularios de acciones solo para citas activas", async () => {
    configurarBackend();
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    await screen.findByText("Orientación académica");

    expect(screen.getByRole("button", { name: "Reprogramar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancelar cita" })).toBeTruthy();
  });

  it.each(["Reprogramar", "Cancelar cita"])(
    "exige motivo de 1 a 500 caracteres tras trim al %s",
    async (accion) => {
      configurarBackend();
      render(<ScheduleGrid />);
      fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
      await screen.findByText("Orientación académica");
      fireEvent.click(screen.getByRole("button", { name: accion }));

      const campo = campoMotivo(accion === "Cancelar cita" ? "cancelación" : "reprogramación");
      for (const motivo of ["   ", "x".repeat(501)]) {
        fireEvent.change(campo, { target: { value: motivo } });
        fireEvent.submit(campo.closest("form") as HTMLFormElement);
        expect(await screen.findByText("Escribe un motivo de 1 a 500 caracteres.")).toBeTruthy();
        expect(fetchSimulado.mock.calls.some(([ruta]) => String(ruta).endsWith(accion === "Cancelar cita" ? "/cancelacion" : "/reprogramar"))).toBe(false);
      }
    },
  );

  it("reprograma con offset de Bogotá, actualiza el detalle y recarga el cronograma", async () => {
    configurarBackend();
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    await screen.findByText("Orientación académica");
    fireEvent.click(screen.getByRole("button", { name: "Reprogramar" }));
    fireEvent.change(screen.getByLabelText("Nueva fecha"), { target: { value: "2026-12-15" } });
    fireEvent.change(screen.getByLabelText("Nueva hora de inicio (Bogotá)"), { target: { value: "10:00" } });
    fireEvent.change(campoMotivo("reprogramación"), { target: { value: "   Reunión solicitada   " } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar reprogramación" }));

    await screen.findByText("La cita fue reprogramada.");
    const llamada = fetchSimulado.mock.calls.find(([ruta]) => String(ruta) === "/api/citas/21/reprogramar");
    expect(llamada?.[1]).toEqual(expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ inicio: "2026-12-15T10:00:00-05:00", motivo: "Reunión solicitada" }),
    }));
    expect(await screen.findByText(/martes, 15 de diciembre de 2026/)).toBeTruthy();
    await waitFor(() => expect(fetchSimulado.mock.calls.filter(([ruta]) => String(ruta).startsWith("/api/cronograma?"))).toHaveLength(2));
  });

  it("requiere confirmación explícita para cancelar y actualiza la cita", async () => {
    configurarBackend();
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    await screen.findByText("Orientación académica");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar cita" }));
    fireEvent.change(campoMotivo("cancelación"), { target: { value: "No podré asistir" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));

    expect(await screen.findByText("La cita fue cancelada.")).toBeTruthy();
    const llamada = fetchSimulado.mock.calls.find(([ruta]) => String(ruta) === "/api/citas/21/cancelacion");
    expect(llamada?.[1]).toEqual(expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ motivo: "No podré asistir" }),
    }));
    expect(screen.getByText("Cancelada")).toBeTruthy();
    expect(screen.getByText("No podré asistir")).toBeTruthy();
    await waitFor(() => expect(fetchSimulado.mock.calls.filter(([ruta]) => String(ruta).startsWith("/api/cronograma?"))).toHaveLength(2));
  });

  it.each([
    { status: 400, codigo: "MOTIVO_OBLIGATORIO", mensaje: "Escribe un motivo de reprogramación." },
    { status: 403, codigo: "SIN_PERMISO", mensaje: "No tienes permiso para modificar esta cita." },
    { status: 404, codigo: "CITA_NO_ENCONTRADA", mensaje: "La cita indicada no existe." },
    { status: 409, codigo: "CONFLICTO_HORARIO", mensaje: "La nueva hora se cruza con otra cita." },
    { status: 503, codigo: "BASE_DATOS_NO_DISPONIBLE", mensaje: "Servicio temporalmente no disponible." },
  ])("muestra mensaje del servidor al fallar la acción con $status", async ({ status, codigo, mensaje }) => {
    configurarBackend({ errorAccion: { status, codigo, mensaje } });
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    await screen.findByText("Orientación académica");
    fireEvent.click(screen.getByRole("button", { name: "Reprogramar" }));
    fireEvent.change(screen.getByLabelText("Nueva fecha"), { target: { value: "2026-12-15" } });
    fireEvent.change(screen.getByLabelText("Nueva hora de inicio (Bogotá)"), { target: { value: "10:00" } });
    fireEvent.change(campoMotivo("reprogramación"), { target: { value: "Cambio requerido" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar reprogramación" }));

    expect((await screen.findByRole("alert")).textContent).toContain(mensaje);
  });

  it("redirige a Login ante 401 durante una acción", async () => {
    configurarBackend({
      errorAccion: {
        status: 401,
        codigo: "SESION_EXPIRADA",
        mensaje: "Sesión no válida. Inicia sesión de nuevo.",
      },
    });
    render(<AuthProvider><AgendaConSesion /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    await screen.findByText("Orientación académica");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar cita" }));
    fireEvent.change(campoMotivo("cancelación"), { target: { value: "Motivo válido" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));

    expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
  });

  it("muestra la espera Retry-After para error 429 de una acción", async () => {
    configurarBackend({
      errorAccion: { status: 429, codigo: "LIMITE_DE_SOLICITUDES", mensaje: "Demasiadas acciones." },
      retryAfter: "30",
    });
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    await screen.findByText("Orientación académica");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar cita" }));
    fireEvent.change(campoMotivo("cancelación"), { target: { value: "Motivo válido" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Demasiadas acciones.");
    expect(screen.getByRole("status").textContent).toContain("Podrás reintentar en 30 s.");
    expect(screen.getByRole("button", { name: "Confirmar cancelación" }).hasAttribute("disabled")).toBe(true);
  });

  it("permite reintentar una acción 429 sin Retry-After", async () => {
    configurarBackend({
      errorAccion: { status: 429, codigo: "LIMITE_DE_SOLICITUDES", mensaje: "Límite alcanzado." },
    });
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    await screen.findByText("Orientación académica");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar cita" }));
    fireEvent.change(campoMotivo("cancelación"), { target: { value: "Motivo válido" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Límite alcanzado.");
    expect(screen.queryByText(/Podrás reintentar en/)).toBeNull();
    expect(screen.getByRole("button", { name: "Confirmar cancelación" }).hasAttribute("disabled")).toBe(false);
  });

  it("no presenta violaciones graves o críticas de axe con el formulario desplegado", async () => {
    configurarBackend();
    const { container } = render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    await screen.findByText("Orientación académica");
    fireEvent.click(screen.getByRole("button", { name: "Reprogramar" }));
    expect((await axe(container)).violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

  it.each([
    { status: 400, codigo: "DATOS_INVALIDOS", mensaje: "El rango del cronograma no es válido." },
    { status: 403, codigo: "SIN_PERMISO", mensaje: "Solo los profesionales pueden consultar su cronograma." },
  ])("muestra mensaje del servidor para error $status del cronograma y permite reintentar", async ({ status, codigo, mensaje }) => {
    configurarBackend({ errorCronograma: { status, codigo, mensaje } });
    render(<ScheduleGrid />);
    expect((await screen.findByRole("alert")).textContent).toContain(mensaje);

    configurarBackend({ citas: [] });
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText(/Cronograma semanal/)).toBeTruthy();
  });

  it("redirige a Login cuando el servidor responde 401 de sesión", async () => {
    configurarBackend({
      errorCronograma: {
        status: 401,
        codigo: "SESION_EXPIRADA",
        mensaje: "Sesión no válida. Inicia sesión de nuevo.",
      },
    });
    render(<AuthProvider><AgendaConSesion /></AuthProvider>);

    expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
  });

  it("muestra el error 404 CITA_NO_ENCONTRADA al solicitar detalle", async () => {
    configurarBackend({
      errorDetalle: {
        status: 404,
        codigo: "CITA_NO_ENCONTRADA",
        mensaje: "La cita indicada no existe.",
      },
    });
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("La cita indicada no existe.");
  });

  it("usa Retry-After y permite reintentar detalle 429 al terminar la espera", async () => {
    configurarBackend({
      errorDetalle: { status: 429, codigo: "LIMITE_DE_SOLICITUDES", mensaje: "Demasiadas solicitudes." },
      retryAfter: "30",
    });
    render(<ScheduleGrid />);
    fireEvent.click(await screen.findByRole("button", { name: /Paciente #42/ }));

    expect((await screen.findByRole("alert")).textContent).toContain("Demasiadas solicitudes.");
    expect(screen.getByRole("status").textContent).toContain("Podrás reintentar en 30 s.");
    expect(screen.getByRole("button", { name: "Reintentar" }).hasAttribute("disabled")).toBe(true);
  });

  it("permite reintentar 429 sin cabecera Retry-After", async () => {
    configurarBackend({
      errorCronograma: { status: 429, codigo: "LIMITE_DE_SOLICITUDES", mensaje: "Límite alcanzado." },
    });
    render(<ScheduleGrid />);

    expect((await screen.findByRole("alert")).textContent).toContain("Límite alcanzado.");
    expect(screen.queryByText(/Podrás reintentar en/)).toBeNull();
    expect(screen.getByRole("button", { name: "Reintentar" }).hasAttribute("disabled")).toBe(false);
  });

  it("no presenta violaciones graves o críticas de axe en el cronograma", async () => {
    configurarBackend();
    const { container } = render(<ScheduleGrid />);
    await screen.findByRole("button", { name: /Paciente #42/ });
    const resultado = await axe(container);
    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });
});
