// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import MisInscripciones from "./eventos/MisInscripciones";
import Usuarios from "./admin/Usuarios";
import Bitacora from "./admin/Bitacora";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { sesion } from "@/lib/api";

afterEach(() => {
  cleanup();
  sesion.borrar();
  vi.unstubAllGlobals();
});

const pantallas = [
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

function MisInscripcionesConSesion() {
  const { estado, usuario } = useAuth();
  return estado === "autenticado" && usuario
    ? <MisInscripciones onVolverEventos={vi.fn()} />
    : null;
}

function prepararSesionAutenticada() {
  sesion.guardar("token-de-prueba");
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const ruta = String(input);
      let datos: unknown;

      if (ruta.endsWith("/auth/yo")) {
        datos = {
          usuario: {
            id: "usuario-prueba",
            nombre_completo: "Usuario de prueba",
            correo: "usuario@correounivalle.edu.co",
            tipo_documento: "CC",
            numero_documento: "12345678",
            rol: "paciente",
            vinculo: "estudiante",
            debe_cambiar_contrasena: false,
          },
        };
      } else if (ruta.endsWith("/inscripciones")) {
        datos = { inscripciones: [] };
      } else if (ruta.endsWith("/eventos")) {
        datos = { eventos: [] };
      } else {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { codigo: "NO_ENCONTRADO", mensaje: "Ruta no simulada." } }), {
            status: 404,
          }),
        );
      }

      return Promise.resolve(new Response(JSON.stringify(datos), { status: 200 }));
    }),
  );
}

function renderMisInscripciones() {
  prepararSesionAutenticada();
  return render(
    <AuthProvider>
      <MisInscripcionesConSesion />
    </AuthProvider>,
  );
}

describe("pantallas S5", () => {
  it.each(pantallas)("explica la limitación en $nombre sin datos ficticios", ({ renderizar, encabezado, limitacion }) => {
    render(renderizar());

    expect(screen.getByRole("heading", { name: encabezado })).toBeTruthy();
    expect(screen.getByRole("heading", { name: limitacion })).toBeTruthy();
    expect(screen.getByText(/no ofrece|no existen|no se encontró/i)).toBeTruthy();
  });

  it("muestra el estado vacío de MisInscripciones para una sesión autenticada", async () => {
    renderMisInscripciones();

    expect(await screen.findByRole("heading", { name: "Mis inscripciones" })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Aún no tienes inscripciones" })).toBeTruthy();
    expect(screen.getByText("Cuando te inscribas a un evento, aparecerá aquí.")).toBeTruthy();
  });

  it.each(pantallas)("no presenta violaciones graves de accesibilidad en $nombre", async ({ renderizar }) => {
    const { container } = render(renderizar());
    const resultado = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });

    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

  it("no presenta violaciones graves de accesibilidad en MisInscripciones", async () => {
    const { container } = renderMisInscripciones();
    await screen.findByRole("heading", { name: "Aún no tienes inscripciones" });

    const resultado = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });

    expect(resultado.violations.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });
});
