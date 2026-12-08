// @vitest-environment jsdom

import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";

import { Modal } from "./ui";

afterEach(cleanup);

function ModalDePrueba() {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button onClick={() => setAbierto(true)}>
        Abrir modal
      </button>

      {abierto && (
        <Modal
          title="Modal de prueba"
          onClose={() => setAbierto(false)}
        >
          <button>Primer control</button>
          <button>Último control</button>
        </Modal>
      )}
    </>
  );
}

describe("accesibilidad del modal mediante teclado", () => {
  it("coloca el foco en Cerrar cuando se abre el modal", () => {
    render(<ModalDePrueba />);

    fireEvent.click(
      screen.getByRole("button", { name: "Abrir modal" }),
    );

    const cerrar = screen.getByRole("button", {
      name: "Cerrar",
    });

    expect(document.activeElement).toBe(cerrar);
  });

  it("lleva el foco al primer control al presionar Tab desde el último", () => {
    render(<ModalDePrueba />);

    fireEvent.click(
      screen.getByRole("button", { name: "Abrir modal" }),
    );

    const cerrar = screen.getByRole("button", {
      name: "Cerrar",
    });

    const ultimo = screen.getByRole("button", {
      name: "Último control",
    });

    ultimo.focus();

    fireEvent.keyDown(ultimo, { key: "Tab" });

    expect(document.activeElement).toBe(cerrar);
  });

  it("lleva el foco al último control al presionar Shift+Tab desde Cerrar", () => {
    render(<ModalDePrueba />);

    fireEvent.click(
      screen.getByRole("button", { name: "Abrir modal" }),
    );

    const cerrar = screen.getByRole("button", {
      name: "Cerrar",
    });

    const ultimo = screen.getByRole("button", {
      name: "Último control",
    });

    cerrar.focus();

    fireEvent.keyDown(cerrar, {
      key: "Tab",
      shiftKey: true,
    });

    expect(document.activeElement).toBe(ultimo);
  });

  it("cierra con Escape y devuelve el foco al botón Abrir modal", () => {
    render(<ModalDePrueba />);
    const abrir = screen.getByRole("button", { name: "Abrir modal" });

    abrir.focus();
    fireEvent.click(abrir);

    const dialogo = screen.getByRole("dialog");
    fireEvent.keyDown(dialogo, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(abrir);
  });
});
