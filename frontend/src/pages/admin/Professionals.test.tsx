// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import Professionals from "./Professionals";

const laura = { id: "8", nombre_completo: "Laura Gómez", especialidad: "psicologia" };
const andres = { id: "9", nombre_completo: "Andrés Cabrera", especialidad: "odontologia" };
const CONTRASENA = "Abcdef234567";

type Respuesta = { status: number; cuerpo: unknown; cabeceras?: Record<string, string> };
let listas: Respuesta[];
let creacion: Respuesta | Error;
let solicitudes: { metodo: string; ruta: string; cuerpo: unknown }[];

const error = (status: number, codigo: string, mensaje: string, extra = {}): Respuesta =>
  ({ status, cuerpo: { error: { codigo, mensaje, ...extra } } });

beforeEach(() => {
  listas = [{ status: 200, cuerpo: { profesionales: [andres, laura] } }];
  creacion = {
    status: 201,
    cuerpo: {
      profesional: { id: "10", usuario_id: "42", nombre_completo: "Ana Prueba", especialidad: "odontologia" },
      contrasena_temporal: CONTRASENA,
    },
  };
  solicitudes = [];
  vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL, opciones?: RequestInit) => {
    const metodo = opciones?.method ?? "GET";
    solicitudes.push({
      metodo,
      ruta: String(entrada),
      cuerpo: opciones?.body ? JSON.parse(String(opciones.body)) : undefined,
    });
    const respuesta = metodo === "POST" ? creacion : listas.length > 1 ? listas.shift()! : listas[0];
    if (respuesta instanceof Error) throw respuesta;
    return new Response(JSON.stringify(respuesta.cuerpo), {
      status: respuesta.status,
      headers: respuesta.cabeceras,
    });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const envios = () => solicitudes.filter(({ metodo }) => metodo === "POST");

function abrirFormulario() {
  const boton = screen.getByRole("button", { name: "Crear profesional" });
  boton.focus();
  fireEvent.click(boton);
  return screen.getByRole("dialog", { name: "Crear profesional" });
}

function completar(cambios: Record<string, string> = {}) {
  const valores: Record<string, string> = {
    "Nombre completo": " Ana Prueba ",
    "Especialidad": "odontologia",
    "Tipo de documento": "CE",
    "Número de documento": "900123",
    "Correo institucional": "ana.prueba@correounivalle.edu.co",
    "Fecha de nacimiento": "1990-05-10",
    ...cambios,
  };
  for (const [etiqueta, valor] of Object.entries(valores)) {
    fireEvent.change(screen.getByLabelText(new RegExp(`^${etiqueta}`)), { target: { value: valor } });
  }
}

const guardar = () => fireEvent.click(screen.getByRole("button", { name: "Guardar profesional" }));

async function crear() {
  abrirFormulario();
  completar();
  guardar();
  return screen.findByRole("dialog", { name: "Profesional creado" });
}

describe("listado de profesionales", () => {
  it("muestra los profesionales de la API sin aviso de vista previa", async () => {
    render(<Professionals />);

    const fila = await screen.findByRole("row", { name: /Laura Gómez/ });
    expect(within(fila).getByText("Psicología")).toBeTruthy();
    expect(solicitudes[0]).toMatchObject({ metodo: "GET", ruta: "/api/profesionales" });
    expect(screen.queryByText("Vista previa con datos de ejemplo")).toBeNull();
    expect(screen.queryByText("Valentina Ruiz")).toBeNull();
  });

  it("busca por nombre sin distinguir tildes ni mayúsculas", async () => {
    render(<Professionals />);
    await screen.findByText("Laura Gómez");
    const buscador = screen.getByLabelText("Buscar profesional");

    fireEvent.change(buscador, { target: { value: "GOMEZ" } });
    expect(screen.getByText("Laura Gómez")).toBeTruthy();
    expect(screen.queryByText("Andrés Cabrera")).toBeNull();

    fireEvent.change(buscador, { target: { value: "nadie" } });
    expect(screen.getByText("Ningún profesional coincide con la búsqueda.")).toBeTruthy();
  });

  it("informa cuando no hay profesionales", async () => {
    listas = [{ status: 200, cuerpo: { profesionales: [] } }];
    render(<Professionals />);

    expect(await screen.findByRole("heading", { name: "Sin profesionales" })).toBeTruthy();
  });

  it("muestra el error del servidor y permite reintentar", async () => {
    listas.unshift(error(503, "BASE_NO_DISPONIBLE", "El servicio no está disponible."));
    render(<Professionals />);

    expect(await screen.findByText("El servicio no está disponible.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Laura Gómez")).toBeTruthy();
  });
});

describe("creación de profesional", () => {
  it("envía exactamente los datos del contrato y actualiza el listado", async () => {
    render(<Professionals />);
    await screen.findByText("Laura Gómez");
    listas = [{ status: 200, cuerpo: { profesionales: [{ ...laura, nombre_completo: "Ana Prueba" }] } }];
    await crear();

    expect(envios()).toEqual([{
      metodo: "POST",
      ruta: "/api/profesionales",
      cuerpo: {
        nombre_completo: "Ana Prueba",
        especialidad: "odontologia",
        tipo_documento: "CE",
        numero_documento: "900123",
        correo: "ana.prueba@correounivalle.edu.co",
        fecha_nacimiento: "1990-05-10",
      },
    }]);
    expect(await screen.findByRole("row", { name: /Ana Prueba/ })).toBeTruthy();
  });

  it("no envía datos inválidos, explica cada error y enfoca el primero", async () => {
    render(<Professionals />);
    abrirFormulario();
    guardar();

    expect(screen.getByText("Escribe el nombre completo.")).toBeTruthy();
    expect(screen.getByText("Escribe un correo electrónico válido.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/^Nombre completo/));
    expect(envios()).toHaveLength(0);
  });

  it("muestra los errores 400 del servidor en su campo y conserva lo escrito", async () => {
    creacion = error(400, "DATOS_INVALIDOS", "Hay datos por corregir.", {
      detalles: [{ campo: "numero_documento", mensaje: "Documento rechazado." }],
    });
    render(<Professionals />);
    abrirFormulario();
    completar();
    guardar();

    expect(await screen.findByText("Documento rechazado.")).toBeTruthy();
    const documento = screen.getByLabelText(/^Número de documento/) as HTMLInputElement;
    expect(documento.value).toBe("900123");
    expect(document.activeElement).toBe(documento);
  });

  it.each([
    ["409", error(409, "CUENTA_EXISTENTE", "Ya existe. Inicia sesión."),
      "Ya existe una cuenta con el documento o el correo ingresados."],
    ["403", error(403, "SIN_PERMISO", "No tienes permiso para realizar esta acción."),
      "No tienes permiso para realizar esta acción."],
    ["429", { ...error(429, "DEMASIADAS_SOLICITUDES", "Demasiadas solicitudes."), cabeceras: { "Retry-After": "30" } },
      "Demasiadas solicitudes. Puedes intentarlo de nuevo en 30 segundos."],
    ["sin conexión", new TypeError("red"),
      "No pudimos conectarnos con el servidor. Revisa tu conexión e intenta de nuevo."],
  ] as const)("muestra el error %s y permite volver a enviar", async (_caso, respuesta, mensaje) => {
    creacion = respuesta;
    render(<Professionals />);
    abrirFormulario();
    completar();
    guardar();

    expect((await screen.findByText(mensaje)).getAttribute("role")).toBe("alert");
    expect((screen.getByRole("button", { name: "Guardar profesional" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("bloquea un segundo envío y el cierre mientras guarda", async () => {
    render(<Professionals />);
    const dialogo = abrirFormulario();
    completar();
    const formulario = dialogo.querySelector("form")!;
    fireEvent.submit(formulario);
    fireEvent.submit(formulario);
    fireEvent.keyDown(dialogo, { key: "Escape" });

    await screen.findByRole("dialog", { name: "Profesional creado" });
    expect(envios()).toHaveLength(1);
  });
});

describe("contraseña temporal", () => {
  it("se muestra una sola vez y desaparece al confirmar que se guardó", async () => {
    render(<Professionals />);
    await crear();
    expect(screen.getByText(CONTRASENA)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Ya la guardé" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.textContent).not.toContain(CONTRASENA);
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain(CONTRASENA);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Crear profesional" }));

    abrirFormulario();
    expect(document.body.textContent).not.toContain(CONTRASENA);
    expect((screen.getByLabelText(/^Nombre completo/) as HTMLInputElement).value).toBe("");
  });

  it("advierte antes de cerrar con Escape para no perderla por accidente", async () => {
    render(<Professionals />);
    const dialogo = await crear();

    fireEvent.keyDown(dialogo, { key: "Escape" });
    expect(screen.getByText(CONTRASENA)).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("no podrás volver a verla");

    fireEvent.keyDown(dialogo, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("se copia al portapapeles y lo confirma", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<Professionals />);
    await crear();
    fireEvent.click(screen.getByRole("button", { name: "Copiar contraseña" }));

    expect(await screen.findByText("Contraseña copiada.")).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(CONTRASENA);
  });

  it("pide copiarla a mano si el portapapeles no está disponible", async () => {
    vi.stubGlobal("navigator", {});
    render(<Professionals />);
    await crear();
    fireEvent.click(screen.getByRole("button", { name: "Copiar contraseña" }));

    expect(await screen.findByText("No se pudo copiar. Selecciona la contraseña y cópiala manualmente.")).toBeTruthy();
  });
});

describe("accesibilidad", () => {
  it("no tiene violaciones en el listado, los errores ni la contraseña", async () => {
    const { container } = render(<Professionals />);
    await screen.findByText("Laura Gómez");
    expect((await axe(container)).violations).toEqual([]);

    abrirFormulario();
    guardar();
    expect((await axe(container)).violations).toEqual([]);

    completar();
    guardar();
    await screen.findByRole("dialog", { name: "Profesional creado" });
    await waitFor(() => expect(screen.getByText("Laura Gómez")).toBeTruthy());
    expect((await axe(container)).violations).toEqual([]);
  });
});
