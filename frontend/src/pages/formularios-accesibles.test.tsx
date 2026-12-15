// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import CampoContrasena from "@/components/CampoContrasena";
import { textoParaLeer } from "@/lib/useLecturaVoz";
import Events from "./eventos/Events";
import Login from "./Login";
import Register from "./Register";

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ iniciarSesion: vi.fn(), registrar: vi.fn(), sesionTerminada: false }),
}));

const evento = {
  id: "42", nombre: "Taller", descripcion: null, fecha_hora: "2026-12-13T15:00:00.000Z", cupos: 20,
  estado: "activo", cupos_ocupados: 5, cupos_restantes: 15,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T20:00:00-05:00"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const revisar = async (elemento: Element) =>
  (await axe(elemento, { rules: { "color-contrast": { enabled: false } } })).violations;

describe("mostrar contraseña", () => {
  it("muestra y oculta lo escrito sin cambiar el nombre del campo", async () => {
    const { container } = render(<CampoContrasena label="Contraseña" autoComplete="current-password" defaultValue="Secreta1" />);
    const campo = screen.getByLabelText<HTMLInputElement>("Contraseña");
    expect(campo.type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
    expect(campo.type).toBe("text");
    expect(campo.value).toBe("Secreta1");
    expect(await revisar(container)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Ocultar contraseña" }));
    expect(campo.type).toBe("password");
  });

  it("la lectura en voz alta no la dice aunque esté visible", () => {
    render(<CampoContrasena label="Contraseña" autoComplete="new-password" defaultValue="Secreta1" />);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
    expect(textoParaLeer(screen.getByRole("textbox"))).toBe("Contraseña");
  });
});

describe("campos obligatorios y autocompletado", () => {
  it.each([
    ["Login", () => <Login onRegister={vi.fn()} />],
    ["Registro", () => <Register onBack={vi.fn()} onDone={vi.fn()} />],
  ])("%s avisa con texto que todo es obligatorio", (_nombre, pantalla) => {
    render(pantalla());
    expect(screen.getByText(/Todos los campos son obligatorios/)).toBeTruthy();
  });

  it("el registro indica al navegador qué dato va en cada campo", () => {
    const { container } = render(<Register onBack={vi.fn()} onDone={vi.fn()} />);
    const datos = Object.fromEntries([...container.querySelectorAll("input")].map((c) => [c.name, c.autocomplete]));
    expect(datos).toEqual({
      numero_documento: "username", nombre_completo: "name", correo: "email", correo2: "email",
      fecha_nacimiento: "bday", contrasena: "new-password", contrasena2: "new-password",
    });
  });
});

describe("errores del formulario de eventos", () => {
  const escribir = (etiqueta: string, value: string) =>
    fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } });
  const guardar = (nombre: string) =>
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: nombre }));

  async function abrir(accion: string, ...respuestas: Response[]) {
    const fetchSimulado = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ eventos: [evento] })));
    respuestas.forEach((respuesta) => fetchSimulado.mockResolvedValueOnce(respuesta));
    vi.stubGlobal("fetch", fetchSimulado);
    render(<Events admin />);
    await screen.findByRole("heading", { name: "Taller" });
    fireEvent.click(screen.getByRole("button", { name: accion }));
  }

  function comprobarError(etiqueta: RegExp, mensaje: string) {
    const campo = screen.getByLabelText(etiqueta);
    expect(document.activeElement).toBe(campo);
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(campo.getAttribute("aria-describedby")!)?.textContent).toBe(mensaje);
  }

  it("lleva el foco al campo con error y lo enlaza con su mensaje", async () => {
    await abrir("Crear evento");
    guardar("Crear evento");
    comprobarError(/^Nombre del evento/, "Escribe el nombre del evento.");

    escribir("Nombre del evento", "Yoga");
    guardar("Crear evento");
    comprobarError(/^Fecha/, "Elige la fecha del evento.");

    fireEvent.change(screen.getByLabelText(/^Fecha/), { target: { value: "2026-12-11" } });
    guardar("Crear evento");
    comprobarError(/^Hora/, "Elige la hora del evento.");

    fireEvent.change(screen.getByLabelText(/^Hora/), { target: { value: "08:00" } });
    guardar("Crear evento");
    comprobarError(/^Hora/, "La fecha del evento debe ser futura.");
    expect(await revisar(screen.getByRole("dialog"))).toEqual([]);
  });

  it("limita la fecha a partir de hoy y los cupos según los inscritos", async () => {
    await abrir("Editar");
    expect(screen.getByLabelText<HTMLInputElement>("Fecha").min).toBe("2026-12-11");
    expect(screen.getByLabelText<HTMLInputElement>("Cupos disponibles").min).toBe("5");
  });

  it("muestra junto al campo el error que devuelve el servidor", async () => {
    await abrir("Editar", new Response(JSON.stringify({
      error: { codigo: "CUPOS_MENORES_QUE_INSCRITOS", mensaje: "Hay más personas inscritas que cupos." },
    }), { status: 409 }));
    guardar("Guardar cambios");
    await screen.findByRole("alert");
    comprobarError(/^Cupos disponibles/, "Hay más personas inscritas que cupos.");
  });

  it("al cerrar una edición, el formulario de un evento nuevo empieza vacío", async () => {
    await abrir("Editar");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "Crear evento" }));
    expect(screen.getByLabelText<HTMLInputElement>("Nombre del evento").value).toBe("");
  });
});
