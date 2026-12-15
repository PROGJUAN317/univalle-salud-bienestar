// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import App from "@/App";

const usuario = {
  id: "1", nombre_completo: "Ana Prueba", correo: "ana@correounivalle.edu.co", tipo_documento: "CC",
  numero_documento: "12345678", rol: "paciente", vinculo: "estudiante", debe_cambiar_contrasena: false,
};
const evento = (id: string, nombre: string) => ({
  id, nombre, descripcion: null, fecha_hora: "2099-12-20T15:00:00.000Z", cupos: 20, estado: "activo",
  cupos_ocupados: 5, cupos_restantes: 15,
});
const eventos = [evento("42", "Yoga"), evento("43", "Pintura")];
const inscripcion = (item: ReturnType<typeof evento>) => ({ id: `i${item.id}`, estado: "activa", evento: item });
const cita = (id: number, inicio: string, estado = "activa") => ({
  id, paciente_id: 1, paciente_nombre: "Ana Prueba", profesional_id: "8", inicio, fin: inicio, motivo: null, estado,
  origen: "autogestion", creada_por_id: 1, cancelada_por_id: null, cancelada_en: null, motivo_cancelacion: null,
  creado_en: "2026-01-01T15:00:00.000Z",
});

let peticiones: string[];

beforeEach(() => {
  peticiones = [];
  const datos = new Map([["nexo.token", "token"]]);
  vi.stubGlobal("sessionStorage", {
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => datos.set(clave, valor),
    removeItem: (clave: string) => datos.delete(clave),
  });
  vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL, opciones?: RequestInit) => {
    const ruta = String(entrada).replace("/api", "");
    const metodo = opciones?.method ?? "GET";
    peticiones.push(`${metodo} ${ruta}`);
    const cuerpo = ruta === "/auth/yo" ? { usuario }
      : ruta === "/eventos" ? { eventos }
        : metodo === "DELETE" ? { inscripcion: { id: "i43", estado: "cancelada" } }
          : ruta === "/inscripciones" ? { inscripciones: [inscripcion(eventos[1])] }
            : metodo === "POST" ? { inscripcion: { id: "i42", estado: "activa" } }
              : ruta === "/especialidades" ? { especialidades: ["psicologia"] }
                : ruta.includes("/disponibilidad") ? { horarios: ["10:00"] }
                  : ruta.startsWith("/profesionales") ? { profesionales: [{ id: "8", nombre_completo: "Carla Ruiz", especialidad: "psicologia" }] }
                    : { datos: [cita(1, "2099-12-10T16:00:00.000Z"), cita(2, "2020-12-10T16:00:00.000Z")], pagina: 1, limite: 50, total: 2 };
    return new Response(JSON.stringify(cuerpo), { status: 200 });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function abrir(nombre: string) {
  render(<App />);
  const menu = await screen.findByRole("navigation", { name: "Menú de Usuario" });
  fireEvent.click(within(menu).getByRole("button", { name: nombre }));
}

describe("confirmaciones antes de actuar", () => {
  it("marca desde el inicio el evento en el que ya hay inscripción", async () => {
    await abrir("Eventos");
    const tarjeta = await screen.findByRole("article", { name: "Pintura" });
    await waitFor(() => expect(within(tarjeta).getByRole("button", { name: "Ya inscrito" })).toBeTruthy());
  });

  it("pide confirmar la inscripción con un resumen y volver no envía nada", async () => {
    await abrir("Eventos");
    const boton = within(await screen.findByRole("article", { name: "Yoga" })).getByRole("button", { name: "Inscribirme" });
    boton.focus();
    fireEvent.click(boton);

    const dialogo = screen.getByRole("dialog", { name: "Confirmar inscripción" });
    expect(dialogo.textContent).toContain("Yoga");
    expect(dialogo.textContent).toContain("Quedan 15 de 20");
    expect((await axe(dialogo, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);

    fireEvent.click(within(dialogo).getByRole("button", { name: "Volver" }));
    expect(document.activeElement).toBe(boton);
    expect(peticiones.some((peticion) => peticion.startsWith("POST"))).toBe(false);
  });

  it("al inscribirse, el foco va al título porque el botón queda deshabilitado", async () => {
    await abrir("Eventos");
    const boton = within(await screen.findByRole("article", { name: "Yoga" })).getByRole("button", { name: "Inscribirme" });
    boton.focus();
    fireEvent.click(boton);
    fireEvent.click(screen.getByRole("button", { name: "Confirmar inscripción" }));

    expect(await screen.findByText("Tu inscripción a “Yoga” fue confirmada.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });

  it("permite conservar la inscripción en vez de cancelarla", async () => {
    await abrir("Mis inscripciones");
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar inscripción" }));
    const dialogo = screen.getByRole("dialog", { name: "Cancelar inscripción" });
    expect(dialogo.textContent).toContain("Pintura");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Conservar inscripción" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(peticiones.some((peticion) => peticion.startsWith("DELETE"))).toBe(false);
  });

  it("muestra el resumen de la cita antes de confirmarla", async () => {
    await abrir("Agendar cita");
    fireEvent.click(await screen.findByRole("button", { name: "Psicología" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Carla Ruiz" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
    const dias = [...document.querySelectorAll<HTMLButtonElement>(".calendar-grid button")];
    fireEvent.click(dias.find((dia) => !dia.disabled)!);
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(await screen.findByRole("button", { name: "10:00 · Disponible" }));

    const resumen = screen.getByRole("region", { name: "Revisa antes de confirmar" });
    expect(resumen.textContent).toContain("Psicología");
    expect(resumen.textContent).toContain("Carla Ruiz");
    expect(resumen.textContent).toContain("10:00");
  });
});

describe("pestañas de Mis citas con teclado", () => {
  it("las flechas, Inicio y Fin cambian de pestaña y solo la elegida recibe Tab", async () => {
    await abrir("Mis citas");
    const proximas = await screen.findByRole("tab", { name: /Próximas/ });
    const historial = screen.getByRole("tab", { name: /Historial/ });
    expect([proximas.tabIndex, historial.tabIndex]).toEqual([0, -1]);

    proximas.focus();
    fireEvent.keyDown(proximas, { key: "ArrowRight" });
    expect(document.activeElement).toBe(historial);
    expect(historial.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel", { name: /Historial/ }).textContent).toContain("2020");

    fireEvent.keyDown(historial, { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Canceladas/ }));
    expect(screen.getByRole("tabpanel").textContent).toContain("No hay citas canceladas");
  });
});
