import { EstadoCarga, EstadoError, Icon, PageTitle } from "@/components/ui";
import type { Metricas, MetricasRespuesta, Page } from "@/lib/types";
import { useConsulta } from "@/lib/useConsulta";

const porcentaje = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 100) : 0);

function Barras({ titulo, descripcion, filas }: { titulo: string; descripcion: string; filas: [string, number][] }) {
  const total = filas.reduce((suma, [, valor]) => suma + valor, 0);
  return (
    <section className="surface">
      <div className="section-head compact"><div><h2>{titulo}</h2><p>{descripcion}</p></div></div>
      {filas.map(([nombre, valor]) => (
        <div className="bar-row" key={nombre}>
          <span>{nombre}</span>
          <div aria-hidden="true"><i style={{ width: `${porcentaje(valor, total)}%` }} /></div>
          <strong>{valor}</strong>
        </div>
      ))}
    </section>
  );
}

function Cifras({ usuarios, citas, eventos }: Metricas) {
  const tarjetas: [string, string | number, string][] = [
    ["Usuarios activos", usuarios.activos, "users"],
    ["Citas próximas", citas.proximas, "calendar"],
    ["Eventos próximos", eventos.proximos, "spark"],
    ["Cupos ocupados", `${porcentaje(eventos.cupos_ocupados, eventos.cupos)} %`, "grid"],
  ];
  return (
    <>
      <div className="stat-grid">
        {tarjetas.map(([nombre, valor, icono]) => (
          <article className="stat-card" key={nombre}>
            <span><Icon name={icono} /></span><small>{nombre}</small><strong>{valor}</strong>
          </article>
        ))}
      </div>
      <div className="admin-grid">
        <Barras
          titulo="Citas por especialidad"
          descripcion="Citas activas que aún no empiezan"
          filas={[
            ["Psicología", citas.proximas_por_especialidad.psicologia],
            ["Odontología", citas.proximas_por_especialidad.odontologia],
          ]}
        />
        <Barras
          titulo="Usuarios por rol"
          descripcion="Cuentas activas"
          filas={[
            ["Pacientes", usuarios.por_rol.paciente],
            ["Profesionales", usuarios.por_rol.profesional],
            ["Administradores", usuarios.por_rol.administrador],
          ]}
        />
      </div>
    </>
  );
}

const ACCIONES: [Page, string, string][] = [
  ["profesionales", "Crear profesional", "user"],
  ["representacion", "Agendar por alguien", "users"],
  ["admin-eventos", "Crear evento", "spark"],
];

function AdminPanel({ setPage }: { setPage: (p: Page) => void }) {
  const { datos, error, reintentar } = useConsulta<MetricasRespuesta>(
    "/metricas",
    "No se pudieron cargar las cifras. Intenta de nuevo.",
  );
  return (
    <>
      <PageTitle eyebrow="Vista general" title="Panel administrativo" description="Resumen del servicio en la sede Tuluá." />
      {error
        ? <EstadoError mensaje={error} onReintentar={reintentar} />
        : datos ? <Cifras {...datos.metricas} /> : <EstadoCarga mensaje="Cargando las cifras…" />}
      <section className="surface acciones-rapidas">
        <div className="section-head compact"><div><h2>Acciones rápidas</h2><p>Gestión frecuente</p></div></div>
        {ACCIONES.map(([pagina, texto, icono]) => (
          <button className="admin-link" type="button" key={pagina} onClick={() => setPage(pagina)}>
            <Icon name={icono} />{texto}<Icon name="arrow" />
          </button>
        ))}
      </section>
    </>
  );
}

export default AdminPanel;
