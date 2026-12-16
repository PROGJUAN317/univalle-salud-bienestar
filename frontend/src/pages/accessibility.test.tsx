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
    renderizar: () => <Representation onVerCitas={vi.fn()} />,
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
        paciente_nombre: "Ana Prueba",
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
        paciente_nombre: "Ana Prueba",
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
        paciente_nombre: "Ana Prueba",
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
    abrir: async () => {
      vi.stubGlobal("fetch", vi.fn(async (_entrada: RequestInfo | URL, opciones?: RequestInit) =>
        opciones?.method === "POST"
          ? new Response(JSON.stringify({
            profesional: { id: "8", usuario_id: "42", nombre_completo: "Ana Prueba", especialidad: "psicologia" },
            contrasena_temporal: "Abcdef234567",
          }), { status: 201 })
          : new Response(JSON.stringify({ profesionales: [] }), { status: 200 })));
      const { container } = render(<Professionals />);
      fireEvent.click(screen.getByRole("button", { name: "Crear profesional" }));
      for (const [etiqueta, valor] of [
        [/^Nombre completo/, "Ana Prueba"],
        [/^Número de documento/, "900123"],
        [/^Correo institucional/, "ana@correounivalle.edu.co"],
        [/^Fecha de nacimiento/, "1990-05-10"],
      ] as const) {
        fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
      }
      fireEvent.click(screen.getByRole("button", { name: "Guardar profesional" }));
      await screen.findByRole("dialog", { name: "Profesional creado" });
      return container;
    },
  },
  {
    nombre: "creación de evento",
    abrir: async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
        JSON.stringify({ eventos: [] }),
        { status: 200 },
      )));
      const { container } = render(<Events admin />);
      fireEvent.click(await screen.findByRole("button", { name: "Crear evento" }));
      return container;
    },
  },
  {
    nombre: "edición de evento",
    abrir: async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
        JSON.stringify({ eventos: [{
          id: "42",
          nombre: "Taller accesible",
          descripcion: "Descripción",
          fecha_hora: "2099-12-20T15:00:00.000Z",
          cupos: 20,
          estado: "activo",
          cupos_ocupados: 0,
          cupos_restantes: 20,
        }] }),
        { status: 200 },
      )));
      const { container } = render(<Events admin />);
      fireEvent.click(await screen.findByRole("button", { name: "Editar" }));
      await screen.findByRole("dialog", { name: "Editar evento" });
      return container;
    },
  },
  {
    nombre: "confirmación de cancelación de evento",
    abrir: async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
        JSON.stringify({ eventos: [{
          id: "42",
          nombre: "Taller accesible",
          descripcion: null,
          fecha_hora: "2099-12-20T15:00:00.000Z",
          cupos: 20,
          estado: "activo",
          cupos_ocupados: 0,
          cupos_restantes: 20,
        }] }),
        { status: 200 },
      )));
      const { container } = render(<Events admin />);
      fireEvent.click(await screen.findByRole("button", { name: "Cancelar evento" }));
      await screen.findByRole("dialog", { name: "Cancelar evento" });
      return container;
    },
  },
  {
    nombre: "consulta de personas inscritas",
    abrir: async () => {
      vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL) => {
        const ruta = String(entrada);
        const cuerpo = ruta.includes("/inscripciones")
          ? { participantes: [
            { id: "1", nombre_completo: "Ana Persona", estado: "activa" },
          ] }
          : { eventos: [{
            id: "42",
            nombre: "Taller accesible",
            descripcion: null,
            fecha_hora: "2099-12-20T15:00:00.000Z",
            cupos: 20,
            estado: "cancelado",
            cupos_ocupados: 0,
            cupos_restantes: 20,
          }] };
        return new Response(JSON.stringify(cuerpo), { status: 200 });
      }));
      const { container } = render(<Events admin />);
      fireEvent.click(await screen.findByRole("button", { name: "Ver inscritos" }));
      await screen.findByText("Ana Persona");
      return container;
    },
  },
];

async function esperarSinViolacionesGraves(container: HTMLElement) {
  const resultado = await axe(container, {
    rules: { "color-contrast": { enabled: false } },
  });
  const violacionesGraves = resultado.violations.filter(
    ({ impact }) => impact === "moderate" || impact === "serious" || impact === "critical",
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
    if (nombre === "Gestión de eventos") {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
        JSON.stringify({ eventos: [] }),
        { status: 200 },
      )));
    }
    const { container } = render(renderizar());
    if (nombre === "Gestión de eventos") {
      await screen.findByRole("heading", { name: "Sin eventos" });
    }

    await esperarSinViolacionesGraves(container);
  });

  it.each(abrirModales)("no presenta violaciones graves en el modal de $nombre", async ({ abrir }) => {
    const container = await abrir();

    expect(screen.getByRole("dialog")).toBeTruthy();
    await esperarSinViolacionesGraves(container);
  });
});