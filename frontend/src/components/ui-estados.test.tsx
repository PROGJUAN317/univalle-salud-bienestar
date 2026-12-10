// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import {
  EstadoCarga,
  EstadoError,
  EstadoSesionTerminada,
  EstadoVacio,
} from "./ui";

afterEach(cleanup);

describe("estados reutilizables", () => {
  it("representa la carga con estado accesible", () => {
    render(<EstadoCarga mensaje="Cargando citas…" />);

    const estado = screen.getByRole("status");
    expect(estado.textContent).toBe("Cargando citas…");
    expect(estado.getAttribute("aria-busy")).toBe("true");
  });

  it("muestra el título y mensaje del estado vacío", () => {
    render(<EstadoVacio titulo="Sin resultados" mensaje="No hay citas disponibles." />);

    expect(screen.getByRole("heading", { name: "Sin resultados" })).toBeTruthy();
    expect(screen.getByText("No hay citas disponibles.")).toBeTruthy();
  });

  it("muestra el error recibido y permite reintentar", () => {
    const reintentar = vi.fn();
    const mensaje = "El servidor no pudo cargar las citas.";
    render(<EstadoError mensaje={mensaje} onReintentar={reintentar} />);

    expect(screen.getByRole("alert").querySelector("p")?.textContent).toBe(mensaje);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(reintentar).toHaveBeenCalledOnce();
  });

  it("muestra el mensaje exacto de sesión terminada", () => {
    render(<EstadoSesionTerminada />);

    expect(screen.getByRole("alert").textContent).toBe(
      "Tu sesión terminó. Ingresa de nuevo.",
    );
  });

  it("no presenta violaciones graves de accesibilidad", async () => {
    const { container } = render(
      <>
        <EstadoCarga />
        <EstadoVacio mensaje="No hay resultados." />
        <EstadoError mensaje="Error de prueba." onReintentar={vi.fn()} />
        <EstadoSesionTerminada />
      </>,
    );

    const resultado = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    const graves = resultado.violations.filter(
      ({ impact }) => impact === "serious" || impact === "critical",
    );

    expect(graves).toEqual([]);
  });
});