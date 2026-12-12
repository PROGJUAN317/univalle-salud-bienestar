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
    renderizar: () => <Representation />,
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
    nombre: "detalle de una cita",
    abrir: async () => {
      const cita = {
        id: 21,
        paciente_id: 42,
        profesional_id: "8",
        inicio: "2099-12-10T16:00:00.000Z",
        fin: "2099-12-10T17:00:00.000Z",
        motivo: "Consulta de bienestar",
        estado: "activa",
        origen: "autogestion",
        creada_por_id: 42,
        cancelada_por_id: null,
        cancelada_en: null,
        motivo_cancelacion: null,
        creado_en: "2099-12-01T15:00:00.000Z",
      };
      vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL) => {
        const ruta = String(entrada);
        const cuerpo = ruta === "/api/profesionales"
          ? { profesionales: [] }
          : ruta === "/api/citas/21"
            ? { cita }
            : { datos: [cita], pagina: 1, limite: 50, total: 1 };
        return new Response(JSON.stringify(cuerpo), { status: 200 });
      }));
      const { container } = render(<Appointments onReschedule={vi.fn()} />);
      fireEvent.click(await screen.findByRole("button", { name: "Ver detalles" }));
      await screen.findByRole("dialog", { name: "Detalles de la cita" });
      return container;
    },
  },
  {
    nombre: "confirmación de cancelación de cita",
    abrir: async () => {
      const cita = {
        id: 22,
        paciente_id: 42,
        profesional_id: "8",
        inicio: "2099-12-10T16:00:00.000Z",
        fin: "2099-12-10T17:00:00.000Z",
        motivo: "Consulta de bienestar",
        estado: "activa",
        origen: "autogestion",
        creada_por_id: 42,
        cancelada_por_id: null,
        cancelada_en: null,
        motivo_cancelacion: null,
        creado_en: "2099-12-01T15:00:00.000Z",
      };
      vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL) => {
        const cuerpo = String(entrada) === "/api/profesionales"
          ? { profesionales: [] }
          : { datos: [cita], pagina: 1, limite: 50, total: 1 };
        return new Response(JSON.stringify(cuerpo), { status: 200 });
      }));
      const { container } = render(<Appointments onReschedule={vi.fn()} />);
      fireEvent.click(await screen.findByRole("button", { name: "Cancelar cita" }));
      await screen.findByRole("dialog", { name: "Cancelar cita" });
      return container;
    },
  },
  {
    nombre: "diálogo de reprogramación de cita",
    abrir: async () => {
      const cita = {
        id: 23,
        paciente_id: 42,
        profesional_id: "8",
        inicio: "2099-12-10T16:00:00.000Z",
        fin: "2099-12-10T17:00:00.000Z",
        motivo: "Consulta de bienestar",
        estado: "activa",
        origen: "autogestion",
        creada_por_id: 42,
        cancelada_por_id: null,
        cancelada_en: null,
        motivo_cancelacion: null,
        creado_en: "2099-12-01T15:00:00.000Z",
      };
      vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL) => {
        const ruta = String(entrada);
        const cuerpo = ruta === "/api/profesionales"
          ? { profesionales: [] }
          : ruta.includes("/disponibilidad?")
            ? { fecha: "2099-12-10", horarios: ["10:00", "11:00"] }
            : { datos: [cita], pagina: 1, limite: 50, total: 1 };
        return new Response(JSON.stringify(cuerpo), { status: 200 });
      }));
      const { container } = render(<Appointments onReschedule={vi.fn()} />);
      fireEvent.click(await screen.findByRole("button", { name: "Reprogramar" }));
      await screen.findByRole("dialog", { name: "Reprogramar cita" });
      await screen.findByRole("option", { name: "10:00" });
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
    if (nombre === "Cronograma profesional") {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
        JSON.stringify({ citas: [] }),
        { status: 200 },
      )));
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