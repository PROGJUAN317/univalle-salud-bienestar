// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import BotonLecturaVoz from "./BotonLecturaVoz";
import { Field } from "./ui";

const voz = { speak: vi.fn(), cancel: vi.fn(), getVoices: vi.fn(() => [] as { lang: string }[]) };
const guardado = new Map<string, string>();

class LocucionSimulada {
  lang = "";
  rate = 0;
  voice: unknown = null;
  constructor(public text: string) {}
}

const dicho = () => voz.speak.mock.calls.map(([locucion]) => (locucion as LocucionSimulada).text);

function pasarMouse(elemento: Element) {
  fireEvent.mouseOver(elemento);
  act(() => { vi.advanceTimersByTime(300); });
}

function mostrar(contenido = <button type="button">Guardar</button>) {
  return render(<><BotonLecturaVoz />{contenido}</>);
}

function activar() {
  fireEvent.click(screen.getByRole("button", { name: "Leer en voz alta" }));
  voz.speak.mockClear();
  voz.cancel.mockClear();
}

beforeEach(() => {
  vi.useFakeTimers();
  guardado.clear();
  vi.stubGlobal("speechSynthesis", voz);
  vi.stubGlobal("SpeechSynthesisUtterance", LocucionSimulada);
  vi.stubGlobal("localStorage", {
    getItem: (clave: string) => guardado.get(clave) ?? null,
    setItem: (clave: string, valor: string) => guardado.set(clave, valor),
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  voz.getVoices.mockReturnValue([]);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("lectura en voz alta", () => {
  it("inicia apagada y no lee nada", () => {
    mostrar();
    expect(screen.getByRole("button", { name: "Leer en voz alta" }).getAttribute("aria-pressed")).toBe("false");

    pasarMouse(screen.getByText("Guardar"));
    fireEvent.focusIn(screen.getByText("Guardar"));
    expect(voz.speak).not.toHaveBeenCalled();
  });

  it("al activarla y desactivarla cambia aria-pressed y anuncia el estado", () => {
    const { container } = mostrar();
    const region = container.querySelector('[aria-live="polite"]')!;

    fireEvent.click(screen.getByRole("button", { name: "Leer en voz alta" }));
    const boton = screen.getByRole("button", { name: "Detener lectura" });
    expect(boton.getAttribute("aria-pressed")).toBe("true");
    expect(region.textContent).toBe("Lectura en voz alta activada");

    fireEvent.click(boton);
    expect(boton.getAttribute("aria-pressed")).toBe("false");
    expect(region.textContent).toBe("Lectura en voz alta desactivada");
    expect(voz.cancel).toHaveBeenCalled();
  });

  it("lee el nombre accesible al pasar el mouse, en español y cancelando lo anterior", () => {
    mostrar(<button type="button" aria-label="Cerrar sesión"><svg data-testid="icono" /></button>);
    activar();

    pasarMouse(screen.getByTestId("icono"));

    expect(dicho()).toEqual(["Cerrar sesión"]);
    const locucion = voz.speak.mock.calls[0][0] as LocucionSimulada;
    expect(locucion).toMatchObject({ lang: "es-CO", rate: 1 });
    expect(voz.cancel.mock.invocationCallOrder[0]).toBeLessThan(voz.speak.mock.invocationCallOrder[0]);
  });

  it("usa una voz en español aunque no exista la de Colombia", () => {
    voz.getVoices.mockReturnValue([{ lang: "en-US" }, { lang: "es-MX" }]);
    mostrar();
    activar();
    pasarMouse(screen.getByText("Guardar"));
    expect((voz.speak.mock.calls[0][0] as LocucionSimulada).voice).toEqual({ lang: "es-MX" });
  });

  it("no lee los elementos que el puntero solo cruza", () => {
    mostrar(<><button type="button">Uno</button><button type="button">Dos</button></>);
    activar();

    fireEvent.mouseOver(screen.getByText("Uno"));
    act(() => { vi.advanceTimersByTime(50); });
    pasarMouse(screen.getByText("Dos"));

    expect(dicho()).toEqual(["Dos"]);
  });

  it("al llegar con teclado lee la etiqueta, el valor y la ayuda del campo", () => {
    mostrar(
      <Field label="Número de documento" help="Entre 4 y 20 letras o números.">
        <input defaultValue="123456" />
      </Field>,
    );
    activar();

    fireEvent.focusIn(screen.getByRole("textbox"));

    expect(dicho()).toEqual(["Número de documento. 123456. Entre 4 y 20 letras o números."]);
  });

  it("lee aria-labelledby y la opción elegida de una lista", () => {
    mostrar(
      <>
        <span id="titulo-lista">Vínculo</span>
        <select aria-labelledby="titulo-lista" defaultValue="b"><option value="a">Estudiante</option><option value="b">Trabajador</option></select>
      </>,
    );
    activar();
    fireEvent.focusIn(screen.getByRole("combobox"));
    expect(dicho()).toEqual(["Vínculo. Trabajador"]);
  });

  it("nunca dice una contraseña", () => {
    mostrar(
      <>
        <Field label="Contraseña"><input type="password" defaultValue="Secreta1" /></Field>
        <p>Entrega esta clave: <code>Temporal9</code></p>
      </>,
    );
    activar();

    fireEvent.focusIn(document.querySelector("input")!);
    pasarMouse(screen.getByText("Temporal9"));
    pasarMouse(screen.getByText(/Entrega esta clave/));

    expect(dicho()).toEqual(["Contraseña", "Entrega esta clave:"]);
  });

  it("Escape detiene la lectura y la deja activada", () => {
    mostrar();
    activar();
    fireEvent.mouseOver(screen.getByText("Guardar"));
    fireEvent.keyDown(document.body, { key: "Escape" });
    act(() => { vi.advanceTimersByTime(500); });

    expect(voz.cancel).toHaveBeenCalled();
    expect(voz.speak).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Detener lectura" })).toBeTruthy();
  });

  it("recuerda la preferencia y sigue funcionando sin almacenamiento", () => {
    const primera = mostrar();
    activar();
    primera.unmount();
    mostrar();
    expect(screen.getByRole("button", { name: "Detener lectura" })).toBeTruthy();
    cleanup();

    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("bloqueado"); },
      setItem: () => { throw new Error("bloqueado"); },
    });
    mostrar();
    fireEvent.click(screen.getByRole("button", { name: "Leer en voz alta" }));
    expect(screen.getByRole("button", { name: "Detener lectura" })).toBeTruthy();
  });

  it("al desmontarse deja de escuchar y de hablar", () => {
    const { unmount } = mostrar();
    activar();
    unmount();
    expect(voz.cancel).toHaveBeenCalled();
    fireEvent.focusIn(document.body);
    pasarMouse(document.body);
    expect(voz.speak).not.toHaveBeenCalled();
  });

  it("no muestra el botón si el navegador no puede hablar", () => {
    vi.stubGlobal("speechSynthesis", undefined);
    mostrar();
    expect(screen.queryByRole("button", { name: "Leer en voz alta" })).toBeNull();
  });

  it("no tiene violaciones de axe, apagada ni encendida", async () => {
    vi.useRealTimers();
    const { container } = mostrar();
    const revisar = async () => (await axe(container, { rules: { "color-contrast": { enabled: false } } })).violations;
    expect(await revisar()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Leer en voz alta" }));
    expect(await revisar()).toEqual([]);
  });
});
