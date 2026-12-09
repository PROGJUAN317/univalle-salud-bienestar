// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import MisInscripciones from "./eventos/MisInscripciones";
import Usuarios from "./admin/Usuarios";
import Bitacora from "./admin/Bitacora";

afterEach(cleanup);

const pantallas = [
  {
    nombre: "mis inscripciones",
    renderizar: () => <MisInscripciones />,
    encabezado: "Mis inscripciones",
    limitacion: "Aún no podemos mostrar tus inscripciones",
  },
  {
    nombre: "gestión de usuarios",
    renderizar: () => <Usuarios />,
    encabezado: "Gestión de usuarios",
    limitacion: "La gestión de usuarios aún no está disponible",
  },
  {
    nombre: "bitácora",
    renderizar: () => <Bitacora />,
    encabezado: "Bitácora",
    limitacion: "Aún no hay una bitácora disponible para consultar",
  },
];

describe("pantallas S5 con dependencias pendientes", () => {
  it.each(pantallas)("explica la limitación en $nombre sin datos ficticios", ({ renderizar, encabezado, limitacion }) => {
    render(renderizar());

    expect(screen.getByRole("heading", { name: encabezado })).toBeTruthy();
    expect(screen.getByRole("heading", { name: limitacion })).toBeTruthy();
    expect(screen.getByText(/no ofrece|no existen|no se encontró/i)).toBeTruthy();
  });

  it.each(pantallas)("no presenta violaciones graves de accesibilidad en $nombre", async ({ renderizar }) => {
    const { container } = render(renderizar());
    const resultado = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });

    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });
});
