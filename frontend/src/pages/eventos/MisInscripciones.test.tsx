// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import App from "@/App";
import { sesion } from "@/lib/api";

const usuario = {
  id: "7",
  nombre_completo: "Ana Prueba",
  correo: "ana@correounivalle.edu.co",
  tipo_documento: "CC",
  numero_documento: "12345678",
  rol: "paciente",
  vinculo: "estudiante",
  debe_cambiar_contrasena: false,
};

const evento = {
  id: "42",
  nombre: "Taller de bienestar",
  descripcion: "Actividad comunitaria",
  fecha_hora: "2026-12-13T15:00:00.000Z",
  cupos: 20,
  estado: "activo",
  cupos_ocupados: 5,
  cupos_restantes: 15,
};

const inscripcion = {
  id: "81",
  estado: "activa",
  evento: {
    id: evento.id,
    nombre: evento.nombre,
    fecha_hora: evento.fecha_hora,
    estado: "activo",
  },
};

function respuestaJson(datos: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(datos), { status, headers });
}

function prepararSesion() {
  const almacenamiento = new Map<string, string>([["nexo.token", "token-prueba"]]);
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn((clave: string) => almacenamiento.get(clave) ?? null),
    setItem: vi.fn((clave: string, valor: string) => almacenamiento.set(clave, valor)),
    removeItem: vi.fn((clave: string) => almacenamiento.delete(clave)),
  });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  sesion.guardar("token-prueba");
  return almacenamiento;
}

function configurarBackend({
  inscripcionesIniciales = [inscripcion],
  errorListado,
  errorCancelacion,
  retryAfter,
  fallarListadoUnaVez = false,
}: {
  inscripcionesIniciales?: typeof inscripcion[];
  errorListado?: { status: number; codigo: string; mensaje: string };
  errorCancelacion?: { status: number; codigo: string; mensaje: string };
  retryAfter?: string;
  fallarListadoUnaVez?: boolean;
} = {}) {
  let inscripciones = inscripcionesIniciales.map((item) => structuredClone(item));
  let cuposOcupados = evento.cupos_ocupados;
  let falloListadoPendiente = fallarListadoUnaVez;
  const fetchSimulado = vi.fn(async (entrada: RequestInfo | URL, opciones?: RequestInit) => {
    const ruta = String(entrada);
    const metodo = opciones?.method ?? "GET";

    if (ruta === "/api/auth/yo") return respuestaJson({ usuario });
    if (ruta === "/api/eventos") {
      return respuestaJson({ eventos: [{
        ...evento,
        cupos_ocupados: cuposOcupados,
        cupos_restantes: evento.cupos - cuposOcupados,
      }] });
    }
    if (ruta === "/api/inscripciones" && metodo === "GET") {
      if (errorListado && (!fallarListadoUnaVez || falloListadoPendiente)) {
        falloListadoPendiente = false;
        return respuestaJson({ error: errorListado }, errorListado.status);
      }
      return respuestaJson({ inscripciones });
    }
    if (ruta.startsWith("/api/inscripciones/") && metodo === "DELETE") {
      if (errorCancelacion) {
        return respuestaJson(
          { error: errorCancelacion },
          errorCancelacion.status,
          retryAfter ? { "Retry-After": retryAfter } : undefined,
        );
      }
      const id = ruta.split("/").at(-1);
      inscripciones = inscripciones.map((item) => item.id === id
        ? { ...item, estado: "cancelada" }
        : item);
      cuposOcupados = Math.max(cuposOcupados - 1, 0);
      return respuestaJson({ inscripcion: { id, estado: "cancelada" } });
    }
    if (ruta === `/api/eventos/${evento.id}/inscripciones` && metodo === "POST") {
      const existente = inscripciones.find((item) => item.estado === "activa");
      if (existente) {
        return respuestaJson({
          error: {
            codigo: "INSCRIPCION_DUPLICADA",
            mensaje: "Ya tienes una inscripción activa en este evento.",
          },
        }, 409);
      }
      const nueva = { ...inscripcion, id: "82" };
      inscripciones = [...inscripciones, nueva];
      cuposOcupados += 1;
      return respuestaJson({ inscripcion: { id: nueva.id, estado: "activa" } }, 201);
    }
    return respuestaJson({
      error: { codigo: "RUTA_NO_ENCONTRADA", mensaje: "Ruta simulada no encontrada." },
    }, 404);
  });
  vi.stubGlobal("fetch", fetchSimulado);
  return fetchSimulado;
}

function menuUsuario() {
  return screen.getByRole("navigation", { name: "Menú de Usuario" });
}

async function abrirMisInscripciones() {
  const menu = await screen.findByRole("navigation", { name: "Menú de Usuario" });
  fireEvent.click(within(menu).getByRole("button", { name: "Mis inscripciones" }));
}

function fechaEvento() {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(new Date(evento.fecha_hora));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T20:00:00-05:00"));
});

afterEach(() => {
  cleanup();
  sesion.borrar();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Mis inscripciones", () => {
  it("lista inscripciones activas y canceladas con fechas Bogotá, cupos y acciones condicionales", async () => {
    const cancelada = {
      ...inscripcion,
      id: "82",
      estado: "cancelada",
      evento: { ...inscripcion.evento, id: "43", nombre: "Evento cancelado", estado: "cancelado" },
    };
    configurarBackend({ inscripcionesIniciales: [inscripcion, cancelada] });
    prepararSesion();
    render(<App />);

    await abrirMisInscripciones();

    expect(await screen.findByText("Taller de bienestar")).toBeTruthy();
    expect(screen.getAllByText(fechaEvento()).length).toBe(2);
    expect(screen.getByText("5 de 20 cupos ocupados · 15 disponibles")).toBeTruthy();
    expect(screen.getByText("Activa")).toBeTruthy();
    expect(screen.getByText("Cancelada")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Cancelar inscripción" })).toHaveLength(1);
    expect(screen.getByText("El evento fue cancelado; se conserva el registro de tu inscripción.")).toBeTruthy();
  });

  it("muestra carga mientras obtiene el listado y el catálogo", async () => {
    let resolver!: (response: Response) => void;
    configurarBackend();
    const fetchOriginal = vi.mocked(fetch);
    fetchOriginal.mockImplementation(async (entrada, opciones) => {
      const ruta = String(entrada);
      if (ruta === "/api/auth/yo") return respuestaJson({ usuario });
      if (ruta === "/api/eventos") return respuestaJson({ eventos: [evento] });
      if (ruta === "/api/inscripciones") {
        return new Promise<Response>((resolve) => { resolver = resolve; });
      }
      return respuestaJson({ error: { codigo: "NO_ENCONTRADO", mensaje: "Ruta no simulada." } }, 404);
    });
    prepararSesion();
    render(<App />);
    await abrirMisInscripciones();

    expect((await screen.findByRole("status")).textContent).toContain("Cargando tus inscripciones…");
    await act(async () => resolver(respuestaJson({ inscripciones: [] })));
    expect(await screen.findByRole("heading", { name: "Aún no tienes inscripciones" })).toBeTruthy();
  });

  it("presenta estado vacío y permite volver al catálogo", async () => {
    const fetchSimulado = configurarBackend({ inscripcionesIniciales: [] });
    prepararSesion();
    render(<App />);
    await abrirMisInscripciones();

    expect(await screen.findByRole("heading", { name: "Aún no tienes inscripciones" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Volver a Eventos" }));
    expect(await screen.findByRole("heading", { name: "Eventos para ti" })).toBeTruthy();
    expect(fetchSimulado).toHaveBeenCalledWith("/api/eventos", expect.any(Object));
  });

  it("muestra errores al cargar y permite reintentar", async () => {
    configurarBackend({
      inscripcionesIniciales: [],
      errorListado: {
        status: 503,
        codigo: "ERROR_INTERNO",
        mensaje: "No se pudieron cargar las inscripciones.",
      },
      fallarListadoUnaVez: true,
    });
    prepararSesion();
    render(<App />);
    await abrirMisInscripciones();

    expect((await screen.findByRole("alert")).textContent).toContain(
      "No se pudieron cargar las inscripciones.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Aún no tienes inscripciones" })).toBeTruthy();
  });

  it("cancela con DELETE y actualiza inmediatamente el estado y la acción", async () => {
    const fetchSimulado = configurarBackend();
    prepararSesion();
    render(<App />);
    await abrirMisInscripciones();
    await screen.findByText("Taller de bienestar");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar inscripción" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect((await screen.findByRole("status")).textContent).toContain(
      "Cancelaste tu inscripción a “Taller de bienestar”.",
    );
    expect(screen.getByText("Cancelada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar inscripción" })).toBeNull();
    expect(fetchSimulado).toHaveBeenCalledWith(
      "/api/inscripciones/81",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("ante 401 devuelve a Login por el manejador global de sesión", async () => {
    configurarBackend({
      errorCancelacion: {
        status: 401,
        codigo: "SESION_EXPIRADA",
        mensaje: "Sesión inválida.",
      },
    });
    const almacenamiento = prepararSesion();
    render(<App />);
    await abrirMisInscripciones();
    await screen.findByText("Taller de bienestar");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar inscripción" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
    expect(almacenamiento.has("nexo.token")).toBe(false);
  });

  it.each([
    [404, "INSCRIPCION_NO_ENCONTRADA", "La inscripción ya no existe."],
    [409, "INSCRIPCION_YA_CANCELADA", "Esta inscripción ya fue cancelada."],
    [409, "EVENTO_NO_DISPONIBLE", "El evento no permite cancelar ahora."],
  ])("muestra el mensaje del servidor ante %i %s", async (status, codigo, mensaje) => {
    configurarBackend({ errorCancelacion: { status, codigo, mensaje } });
    prepararSesion();
    render(<App />);
    await abrirMisInscripciones();
    await screen.findByText("Taller de bienestar");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar inscripción" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect((await screen.findByRole("alert")).textContent).toContain(mensaje);
  });

  it("muestra el mensaje de 429 junto con el tiempo de Retry-After", async () => {
    configurarBackend({
      errorCancelacion: {
        status: 429,
        codigo: "LIMITE_DE_SOLICITUDES",
        mensaje: "Demasiadas solicitudes.",
      },
      retryAfter: "30",
    });
    prepararSesion();
    render(<App />);
    await abrirMisInscripciones();
    await screen.findByText("Taller de bienestar");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar inscripción" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Demasiadas solicitudes. Puedes intentarlo de nuevo en 30 segundos.",
    );
  });

  it("permite cancelar y volver a inscribirse desde el catálogo", async () => {
    const fetchSimulado = configurarBackend();
    prepararSesion();
    render(<App />);
    await abrirMisInscripciones();
    await screen.findByText("Taller de bienestar");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar inscripción" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));
    expect(await screen.findByText("Cancelada")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Volver a Eventos" }));
    expect(await screen.findByRole("heading", { name: "Eventos para ti" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Inscribirme" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar inscripción" }));
    expect(await screen.findByText("Tu inscripción a “Taller de bienestar” fue confirmada.")).toBeTruthy();
    expect(fetchSimulado).toHaveBeenCalledWith(
      `/api/eventos/${evento.id}/inscripciones`,
      expect.objectContaining({ method: "POST" }),
    );

    fireEvent.click(within(menuUsuario()).getByRole("button", { name: "Mis inscripciones" }));
    expect(await screen.findByText("Activa")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancelar inscripción" })).toBeTruthy();
    expect(screen.getAllByText("5 de 20 cupos ocupados · 15 disponibles").length).toBeGreaterThan(0);
  });

  it("no presenta violaciones graves de accesibilidad en la lista poblada", async () => {
    prepararSesion();
    configurarBackend();
    render(<App />);
    await abrirMisInscripciones();
    await screen.findByText("Taller de bienestar");
    const resultado = await axe(document.querySelector(".content")!);

    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

  it("no presenta violaciones graves de accesibilidad cuando se muestra un error", async () => {
    prepararSesion();
    configurarBackend({
      errorCancelacion: {
        status: 404,
        codigo: "INSCRIPCION_NO_ENCONTRADA",
        mensaje: "La inscripción ya no existe.",
      },
    });
    render(<App />);
    await abrirMisInscripciones();
    await screen.findByText("Taller de bienestar");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar inscripción" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));
    await screen.findByRole("alert");
    const resultado = await axe(document.querySelector(".content")!);

    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });
});
