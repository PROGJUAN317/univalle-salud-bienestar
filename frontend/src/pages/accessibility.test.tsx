// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";

vi.mock("@/auth/AuthContext", () => ({
  useUsuario: () => ({
    nombre_completo: "Ana Pérez",
    rol: "paciente",
  }),
}));

import Welcome from "./Welcome";
import AdminPanel from "./admin/AdminPanel";
import Professionals from "./admin/Professionals";
import Appointments from "./citas/Appointments";
import Representation from "./citas/Representation";
import Schedule from "./citas/Schedule";
import ScheduleGrid from "./citas/ScheduleGrid";
import Events from "./eventos/Events";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const pantallas = [
  {
    nombre: "Inicio",
    renderizar: () => <Welcome setPage={vi.fn()} />,
  },
  {
    nombre: "Panel administrativo",
    renderizar: () => <AdminPanel setPage={vi.fn()} />,
  },
  {
    nombre: "Profesionales",
    renderizar: () => <Professionals />,
  },
  {
    nombre: "Citas",
    renderizar: () => <Appointments onReschedule={vi.fn()} />,
  },
  {
    nombre: "Agendamiento en representación",
    renderizar: () => <Representation onContinue={vi.fn()} />,
  },
  {
    nombre: "Agendamiento de citas",
    renderizar: () => <Schedule role="paciente" onDone={vi.fn()} />,
  },
  {
    nombre: "Cronograma profesional",
    renderizar: () => <ScheduleGrid />,
  },
  {
    nombre: "Eventos para usuarios",
    renderizar: () => <Events />,
  },
  {
    nombre: "Gestión de eventos",
    renderizar: () => <Events admin />,
  },
];

const abrirModales = [
  {
    nombre: "cancelación de una cita del cronograma",
    abrir: () => {
      const { container } = render(<ScheduleGrid />);
      fireEvent.click(screen.getByRole("button", { name: "Cancelar cita" }));
      return container;
    },
  },
  {
    nombre: "creación de profesional",
    abrir: () => {
      const { container } = render(<Professionals />);
      fireEvent.click(screen.getByRole("button", { name: "Crear profesional" }));
      return container;
    },
  },
  {
    nombre: "confirmación de profesional creado",
    abrir: () => {
      const { container } = render(<Professionals />);
      fireEvent.click(screen.getByRole("button", { name: "Crear profesional" }));
      fireEvent.click(screen.getByRole("button", { name: "Guardar profesional" }));
      return container;
    },
  },
  {
    nombre: "creación de evento",
    abrir: () => {
      const { container } = render(<Events admin />);
      fireEvent.click(screen.getByRole("button", { name: "Crear evento" }));
      return container;
    },
  },
  {
    nombre: "edición de evento",
    abrir: () => {
      const { container } = render(<Events admin />);
      fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0]);
      return container;
    },
  },
  {
    nombre: "lista de participantes de evento",
    abrir: () => {
      const { container } = render(<Events admin />);
      fireEvent.click(screen.getAllByRole("button", { name: "Participantes" })[0]);
      return container;
    },
  },
  {
    nombre: "confirmación de eliminación de evento",
    abrir: () => {
      const { container } = render(<Events admin />);
      fireEvent.click(
        screen.getByRole("button", {
          name: "Eliminar Pausa activa: muévete y respira",
        }),
      );
      return container;
    },
  },
];

async function esperarSinViolacionesGraves(container: HTMLElement) {
  const resultado = await axe(container, {
    rules: { "color-contrast": { enabled: false } },
  });
  const violacionesGraves = resultado.violations.filter(
    ({ impact }) => impact === "serious" || impact === "critical",
  );

  expect(violacionesGraves).toEqual([]);
}

describe("accesibilidad de pantallas con axe", () => {
  it.each(pantallas)("no presenta violaciones graves en $nombre", async ({ nombre, renderizar }) => {
    if (nombre === "Citas") {
      vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL) => {
        const cuerpo = String(entrada) === "/api/profesionales"
          ? { profesionales: [] }
          : { datos: [], pagina: 1, limite: 50, total: 0 };
        return new Response(JSON.stringify(cuerpo), { status: 200 });
      }));
    }
    const { container } = render(renderizar());

    await esperarSinViolacionesGraves(container);
  });

  it.each(abrirModales)("no presenta violaciones graves en el modal de $nombre", async ({ abrir }) => {
    const container = await abrir();

    expect(screen.getByRole("dialog")).toBeTruthy();
    await esperarSinViolacionesGraves(container);
  });
});