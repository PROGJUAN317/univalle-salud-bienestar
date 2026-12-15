// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import Login from "@/pages/Login";
import type { Evento } from "@/lib/types";
import Events from "./Events";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T20:00:00-05:00"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const eventoDePrueba: Evento = {
  id: "42",
  nombre: "Taller de bienestar",
  descripcion: null,
  fecha_hora: "2026-12-13T15:00:00.000Z",
  cupos: 20,
  estado: "activo",
  cupos_ocupados: 5,
  cupos_restantes: 15,
};

function normalizarFechaEvento(texto: string): string {
  return texto.toLowerCase()
    .replace(/[\u00a0\u202f\u200e\u200f]/g, " ")
    .replace(/[.,]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function respuestaEventos(eventos: typeof eventoDePrueba[] = [eventoDePrueba]) {
  return new Response(JSON.stringify({ eventos }), { status: 200 });
}

function respuestaError(status: number, codigo: string, mensaje: string, retryAfter?: string) {
  return new Response(JSON.stringify({ error: { codigo, mensaje } }), {
    status,
    headers: retryAfter ? { "Retry-After": retryAfter } : undefined,
  });
}

function EventsConSesion() {
  const { sesionTerminada } = useAuth();
  return sesionTerminada ? <Login onRegister={vi.fn()} /> : <Events />;
}

function EventsAdminConSesion() {
  const { sesionTerminada } = useAuth();
  return sesionTerminada ? <Login onRegister={vi.fn()} /> : <Events admin />;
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

  it("muestra los cuatro mensajes literales según el estado del evento o inscripción", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos([
        { ...eventoDePrueba, id: "42", cupos_restantes: 0 },
        { ...eventoDePrueba, id: "43", fecha_hora: "2026-12-10T15:00:00.000Z" },
        { ...eventoDePrueba, id: "44", estado: "cancelado" },
        { ...eventoDePrueba, id: "45" },
      ]))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        inscripcion: { id: "82", estado: "activa" },
      }), { status: 201 })));
    const { container } = render(<Events />);

    expect(await screen.findByText("Este evento ya no tiene cupos disponibles.")).toBeTruthy();
    expect(screen.getByText("Este evento ya ocurrió.")).toBeTruthy();
    expect(screen.getByText("Este evento fue cancelado.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Inscribirme" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar inscripción" }));
    expect(await screen.findByText("Ya tienes una inscripción activa en este evento.")).toBeTruthy();
    const resultado = await axe(container);
    expect(
      resultado.violations.filter(
        ({ impact }) => impact === "serious" || impact === "critical",
      ),
    ).toEqual([]);
  });

  it("tras 201 actualiza la inscripción y cupos sin volver a cargar el catálogo", async () => {
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(new Response(JSON.stringify({
        inscripcion: { id: "81", estado: "activa" },
      }), { status: 201 }));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events />);

    fireEvent.click(await screen.findByRole("button", { name: "Inscribirme" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar inscripción" }));

    expect(await screen.findByText("Tu inscripción a “Taller de bienestar” fue confirmada.")).toBeTruthy();
    expect(screen.getByText("6 de 20 cupos ocupados · 14 disponibles")).toBeTruthy();
    expect(screen.getByText("Ya tienes una inscripción activa en este evento.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ya inscrito" }).hasAttribute("disabled")).toBe(true);
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
    expect(fetchSimulado.mock.calls[1][1]?.method).toBe("POST");
    expect(fetchSimulado.mock.calls[1][0]).toBe("/api/eventos/42/inscripciones");
  });

  it.each([
    ["CUPOS_AGOTADOS", "Este evento ya no tiene cupos disponibles."],
    ["INSCRIPCION_DUPLICADA", "Ya tienes una inscripción activa en este evento."],
    ["EVENTO_NO_DISPONIBLE", "Este evento fue cancelado."],
    ["EVENTO_NO_DISPONIBLE", "Este evento ya ocurrió."],
  ])("muestra el mensaje contractual de %s", async (codigo, mensaje) => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(409, codigo, mensaje)));
    render(<Events />);

    fireEvent.click(await screen.findByRole("button", { name: "Inscribirme" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar inscripción" }));

    expect((await screen.findByRole("alert")).textContent).toContain(mensaje);
  });

  it("ante 401 devuelve a Login mediante el manejo global de sesión", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(
        401,
        "SESION_EXPIRADA",
        "Sesión no válida. Inicia sesión de nuevo.",
      )));
    render(<AuthProvider><EventsConSesion /></AuthProvider>);

    fireEvent.click(await screen.findByRole("button", { name: "Inscribirme" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar inscripción" }));

    expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
  });

  it("muestra el mensaje de 429 y el tiempo de Retry-After", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(
        429,
        "LIMITE_DE_SOLICITUDES",
        "Demasiadas solicitudes.",
        "45",
      )));
    render(<Events />);

    fireEvent.click(await screen.findByRole("button", { name: "Inscribirme" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar inscripción" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Demasiadas solicitudes. Puedes intentarlo de nuevo en 45 segundos.",
    );
    expect(screen.getByRole("button", { name: "Inscribirme" }).hasAttribute("disabled")).toBe(false);
  });

  it("muestra cupos, descripción nula y la fecha en hora de Bogotá", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaEventos()));
    render(<Events />);

    expect(await screen.findByRole("heading", { name: "Taller de bienestar" })).toBeTruthy();
    expect(screen.getByText("Descripción no disponible.")).toBeTruthy();
    expect(screen.getByText(/5 de 20 cupos ocupados · 15 disponibles/)).toBeTruthy();
    const textoFecha = screen.getByText(/13 de diciembre de 2026/).textContent ?? "";
    expect(normalizarFechaEvento(textoFecha))
      .toMatch(/13 de diciembre de 2026\D+10:00(?:\s*[ap]\s*m)?/);
    expect(screen.queryByText(/participantes/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Inscribirme" }).hasAttribute("disabled")).toBe(false);
  });

  it("marca los eventos sin cupos y cancelados con texto", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaEventos([
      { ...eventoDePrueba, id: "43", cupos_ocupados: 20, cupos_restantes: 0 },
      { ...eventoDePrueba, id: "44", estado: "cancelado" },
    ])));
    render(<Events />);

    expect(await screen.findByRole("button", { name: "Sin cupos disponibles" })).toBeTruthy();
    expect(screen.getByText("Este evento fue cancelado.")).toBeTruthy();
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

describe("gestión administrativa de eventos", () => {
  it("carga los eventos reales, su estado y cupos, sin ejemplos ni aviso de vista previa", async () => {
    const cancelado = {
      ...eventoDePrueba,
      id: "43",
      nombre: "Evento cancelado real",
      estado: "cancelado" as const,
      descripcion: "Actividad suspendida.",
      fecha_hora: "2026-12-14T15:00:00.000Z",
    };
    const fetchSimulado = vi.fn().mockResolvedValue(
      respuestaEventos([eventoDePrueba, cancelado]),
    );
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);

    expect(await screen.findByRole("heading", { name: "Taller de bienestar" })).toBeTruthy();
    expect(screen.getByText("Evento cancelado real")).toBeTruthy();
    expect(screen.getByText("Actividad suspendida.")).toBeTruthy();
    expect(screen.getByText("Activo")).toBeTruthy();
    expect(screen.getByText("Cancelado")).toBeTruthy();
    expect(screen.getAllByText(/5 de 20 cupos ocupados · 15 disponibles/)).toHaveLength(2);
    const textoFecha = screen.getByText(/13 de diciembre de 2026/).textContent ?? "";
    expect(normalizarFechaEvento(textoFecha))
      .toMatch(/13 de diciembre de 2026\D+10:00(?:\s*[ap]\s*m)?/);
    expect(screen.queryByText("Pausa activa: muévete y respira")).toBeNull();
    expect(screen.queryByRole("note", { name: "Aviso de datos de ejemplo" })).toBeNull();
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
    expect(fetchSimulado.mock.calls[0][0]).toBe("/api/eventos");
  });

  it("crea un evento en hora de Bogotá y lo añade a la lista", async () => {
    const creado = {
      ...eventoDePrueba,
      id: "51",
      nombre: "Jornada de autocuidado",
      descripcion: "Pausa y bienestar.",
      fecha_hora: "2026-12-20T20:00:00.000Z",
      cupos: 30,
      cupos_ocupados: 0,
      cupos_restantes: 30,
    };
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(new Response(JSON.stringify({ evento: creado }), { status: 201 }));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Crear evento" }));
    fireEvent.change(screen.getByLabelText("Nombre del evento"), {
      target: { value: "  Jornada de autocuidado  " },
    });
    fireEvent.change(screen.getByLabelText("Descripción"), {
      target: { value: "  Pausa y bienestar.  " },
    });
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("Hora"), { target: { value: "15:00" } });
    fireEvent.change(screen.getByLabelText("Cupos disponibles"), { target: { value: "30" } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Crear evento" }))
      .getByRole("button", { name: "Crear evento" }));

    expect((await screen.findByRole("status")).textContent).toContain(
      "Se creó el evento “Jornada de autocuidado”.",
    );
    expect(screen.getByRole("heading", { name: "Jornada de autocuidado" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Crear evento" })).toBeNull();
    expect(fetchSimulado.mock.calls[1][0]).toBe("/api/eventos");
    expect(fetchSimulado.mock.calls[1][1]?.method).toBe("POST");
    expect(JSON.parse(String(fetchSimulado.mock.calls[1][1]?.body))).toEqual({
      nombre: "Jornada de autocuidado",
      descripcion: "Pausa y bienestar.",
      fecha_hora: "2026-12-20T15:00:00-05:00",
      cupos: 30,
    });
  });

  it("valida nombre vacío y cupos no positivos sin enviar la petición", async () => {
    const fetchSimulado = vi.fn().mockResolvedValue(respuestaEventos());
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Crear evento" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Crear evento" }))
      .getByRole("button", { name: "Crear evento" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Escribe el nombre del evento.");

    fireEvent.change(screen.getByLabelText("Nombre del evento"), { target: { value: "Taller" } });
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("Hora"), { target: { value: "15:00" } });
    fireEvent.change(screen.getByLabelText("Cupos disponibles"), { target: { value: "0" } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Crear evento" }))
      .getByRole("button", { name: "Crear evento" }));
    expect(await screen.findByText("Los cupos deben ser un número entero mayor que 0.")).toBeTruthy();
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "Crear evento" })).toBeTruthy();
  });

  it.each([
    [400, "DATOS_INVALIDOS"],
    [403, "SIN_PERMISO"],
    [429, "LIMITE_DE_SOLICITUDES"],
    [503, "SERVICIO_NO_DISPONIBLE"],
  ])("conserva el formulario y muestra el error HTTP %i", async (status, codigo) => {
    const mensaje = `Error del servidor ${status}.`;
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(
        status,
        codigo,
        mensaje,
        status === 429 ? "35" : undefined,
      ));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Crear evento" }));
    fireEvent.change(screen.getByLabelText("Nombre del evento"), { target: { value: "Taller" } });
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("Hora"), { target: { value: "15:00" } });
    fireEvent.change(screen.getByLabelText("Cupos disponibles"), { target: { value: "12" } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Crear evento" }))
      .getByRole("button", { name: "Crear evento" }));

    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toContain(mensaje);
    if (status === 429) expect(alerta.textContent).toContain("35 segundos");
    expect((screen.getByLabelText("Nombre del evento") as HTMLInputElement).value).toBe("Taller");
    expect((screen.getByLabelText("Cupos disponibles") as HTMLInputElement).value).toBe("12");
    expect(screen.getByRole("dialog", { name: "Crear evento" })).toBeTruthy();
  });

  it("deja que el manejo global de sesión envíe al login en 401", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(
        401,
        "SESION_EXPIRADA",
        "Sesión no válida. Inicia sesión de nuevo.",
      )));
    render(<AuthProvider><EventsAdminConSesion /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Crear evento" }));
    fireEvent.change(screen.getByLabelText("Nombre del evento"), { target: { value: "Taller" } });
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("Hora"), { target: { value: "15:00" } });
    fireEvent.change(screen.getByLabelText("Cupos disponibles"), { target: { value: "12" } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Crear evento" }))
      .getByRole("button", { name: "Crear evento" }));

    expect(await screen.findByText("Tu sesión terminó. Ingresa de nuevo.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
  });

  it("reintenta la carga después de un 429 del listado", async () => {
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaError(429, "LIMITE", "Espera para consultar.", "20"))
      .mockResolvedValueOnce(respuestaEventos());
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);

    expect((await screen.findByRole("alert")).textContent).toContain("Espera para consultar.");
    expect(screen.getByRole("alert").textContent).toContain("20 segundos");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Taller de bienestar" })).toBeTruthy();
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
  });

  it("precarga y edita los datos, enviando null para borrar la descripción", async () => {
    const inicial = { ...eventoDePrueba, descripcion: "Descripción previa." };
    const actualizado = {
      ...inicial,
      nombre: "Taller actualizado",
      descripcion: null,
      fecha_hora: "2026-12-20T20:00:00.000Z",
      cupos: 25,
    };
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos([inicial]))
      .mockResolvedValueOnce(new Response(JSON.stringify({ evento: actualizado }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar" }));

    expect((screen.getByLabelText("Nombre del evento") as HTMLInputElement).value)
      .toBe("Taller de bienestar");
    expect((screen.getByLabelText("Fecha") as HTMLInputElement).value).toBe("2026-12-13");
    expect((screen.getByLabelText("Hora") as HTMLInputElement).value).toBe("10:00");
    expect((screen.getByLabelText("Cupos disponibles") as HTMLInputElement).value).toBe("20");
    fireEvent.change(screen.getByLabelText("Nombre del evento"), {
      target: { value: "Taller actualizado" },
    });
    fireEvent.change(screen.getByLabelText("Descripción"), { target: { value: "  " } });
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("Hora"), { target: { value: "15:00" } });
    fireEvent.change(screen.getByLabelText("Cupos disponibles"), { target: { value: "25" } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Editar evento" }))
      .getByRole("button", { name: "Guardar cambios" }));

    expect((await screen.findByRole("status")).textContent).toContain(
      "Se actualizó el evento “Taller actualizado”.",
    );
    expect(screen.getByRole("heading", { name: "Taller actualizado" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Editar evento" })).toBeNull();
    expect(fetchSimulado.mock.calls[1][0]).toBe("/api/eventos/42");
    expect(fetchSimulado.mock.calls[1][1]?.method).toBe("PATCH");
    expect(JSON.parse(String(fetchSimulado.mock.calls[1][1]?.body))).toEqual({
      nombre: "Taller actualizado",
      descripcion: null,
      fecha_hora: "2026-12-20T15:00:00-05:00",
      cupos: 25,
    });
  });

  it("valida nombre, fecha futura y cupos al editar", async () => {
    const fetchSimulado = vi.fn().mockResolvedValue(respuestaEventos());
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar" }));
    fireEvent.change(screen.getByLabelText("Nombre del evento"), { target: { value: " " } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Editar evento" }))
      .getByRole("button", { name: "Guardar cambios" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Escribe el nombre del evento.");

    fireEvent.change(screen.getByLabelText("Nombre del evento"), { target: { value: "Taller" } });
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-10" } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Editar evento" }))
      .getByRole("button", { name: "Guardar cambios" }));
    expect((await screen.findByRole("alert")).textContent).toContain("La fecha del evento debe ser futura.");

    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("Cupos disponibles"), { target: { value: "1.5" } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Editar evento" }))
      .getByRole("button", { name: "Guardar cambios" }));
    expect((await screen.findByRole("alert")).textContent)
      .toContain("Los cupos deben ser un número entero mayor que 0.");
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
  });

  it.each([
    [400, "DATOS_INVALIDOS"],
    [403, "SIN_PERMISO"],
    [404, "EVENTO_NO_ENCONTRADO"],
    [409, "CUPOS_MENORES_QUE_INSCRITOS"],
    [409, "EVENTO_NO_DISPONIBLE"],
    [429, "LIMITE_DE_SOLICITUDES"],
    [503, "SERVICIO_NO_DISPONIBLE"],
  ])("conserva edición y muestra el error %i %s", async (status, codigo) => {
    const mensaje = `Error ${codigo}.`;
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(status, codigo, mensaje, status === 429 ? "25" : undefined));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar" }));
    fireEvent.change(screen.getByLabelText("Nombre del evento"), { target: { value: "Cambio pendiente" } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Editar evento" }))
      .getByRole("button", { name: "Guardar cambios" }));

    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toContain(mensaje);
    if (status === 429) expect(alerta.textContent).toContain("25 segundos");
    expect((screen.getByLabelText("Nombre del evento") as HTMLInputElement).value)
      .toBe("Cambio pendiente");
    expect(screen.getByRole("dialog", { name: "Editar evento" })).toBeTruthy();
  });

  it("edición 401 conserva la redirección global a Login", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(401, "SESION_EXPIRADA", "Sesión terminada.")));
    render(<AuthProvider><EventsAdminConSesion /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Editar" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Editar evento" }))
      .getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
  });

  it("cancela el evento sin borrar ni cancelar sus inscripciones", async () => {
    const cancelado = { ...eventoDePrueba, estado: "cancelado" as const };
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(new Response(JSON.stringify({ evento: cancelado }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar evento" }));
    expect(screen.getByRole("dialog", { name: "Cancelar evento" }).textContent)
      .toContain("El registro y las inscripciones existentes se conservarán.");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));

    expect((await screen.findByRole("status")).textContent)
      .toContain("Sus inscripciones se conservaron.");
    expect(screen.getByText("Cancelado")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar evento" })).toBeNull();
    expect(fetchSimulado.mock.calls[1][0]).toBe("/api/eventos/42");
    expect(fetchSimulado.mock.calls[1][1]?.method).toBe("DELETE");
  });

  it.each([
    [403, "SIN_PERMISO"],
    [404, "EVENTO_NO_ENCONTRADO"],
    [409, "EVENTO_YA_CANCELADO"],
    [429, "LIMITE_DE_SOLICITUDES"],
    [503, "SERVICIO_NO_DISPONIBLE"],
  ])("cancelación conserva confirmación en HTTP %i %s", async (status, codigo) => {
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(status, codigo, `Error ${codigo}.`, status === 429 ? "12" : undefined));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar evento" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));
    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toContain(`Error ${codigo}.`);
    if (status === 429) expect(alerta.textContent).toContain("12 segundos");
    expect(screen.getByRole("dialog", { name: "Cancelar evento" })).toBeTruthy();
  });

  it("cancelación 401 conserva la redirección global a Login", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(401, "SESION_EXPIRADA", "Sesión terminada.")));
    render(<AuthProvider><EventsAdminConSesion /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar evento" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelación" }));
    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
  });

  it("consulta inscritos activos y cancelados, incluyendo eventos cancelados", async () => {
    const eventoCancelado = { ...eventoDePrueba, estado: "cancelado" as const };
    const personas = [
      { id: "1", nombre_completo: "Ana Persona", estado: "activa" },
      { id: "2", nombre_completo: "Luis Persona", estado: "cancelada" },
    ];
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos([eventoCancelado]))
      .mockResolvedValueOnce(new Response(JSON.stringify({ participantes: personas }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver inscritos" }));

    expect(await screen.findByText("Ana Persona")).toBeTruthy();
    expect(screen.getByText("Luis Persona")).toBeTruthy();
    expect(screen.getByText("Activa")).toBeTruthy();
    expect(screen.getByText("Cancelada")).toBeTruthy();
    expect(fetchSimulado.mock.calls[1][0]).toBe("/api/eventos/42/inscripciones");
  });

  it("muestra lista vacía al no haber inscritos y permite reintentar errores", async () => {
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(429, "LIMITE", "Consulta limitada.", "18"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ participantes: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver inscritos" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Consulta limitada.");
    expect(screen.getByRole("alert").textContent).toContain("18 segundos");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Este evento todavía no tiene personas inscritas.")).toBeTruthy();
  });

  it.each([
    [403, "SIN_PERMISO"],
    [404, "EVENTO_NO_ENCONTRADO"],
    [503, "SERVICIO_NO_DISPONIBLE"],
  ])("muestra error al consultar inscritos: %i %s", async (status, codigo) => {
    const fetchSimulado = vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(status, codigo, `Error ${codigo}.`));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver inscritos" }));
    expect((await screen.findByRole("alert")).textContent).toContain(`Error ${codigo}.`);
  });

  it("consulta de inscritos 401 conserva la redirección global a Login", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(respuestaEventos())
      .mockResolvedValueOnce(respuestaError(401, "SESION_EXPIRADA", "Sesión terminada.")));
    render(<AuthProvider><EventsAdminConSesion /></AuthProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Ver inscritos" }));
    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeTruthy();
  });

  it("no presenta violaciones graves de accesibilidad en la gestión", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaEventos()));
    const { container } = render(<Events admin />);
    await screen.findByRole("heading", { name: "Taller de bienestar" });
    const resultado = await axe(container);
    expect(resultado.violations.filter(({ impact }) => (
      impact === "serious" || impact === "critical"
    ))).toEqual([]);
  });

  it("el diálogo de creación es accesible", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respuestaEventos()));
    const { container } = render(<Events admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Crear evento" }));
    const resultado = await axe(container);
    expect(resultado.violations.filter(({ impact }) => (
      impact === "serious" || impact === "critical"
    ))).toEqual([]);
  });
});
