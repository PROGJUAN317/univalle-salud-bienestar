import { useEffect, useState } from "react";
import { EstadoCarga, EstadoError, EstadoVacio, Icon, PageTitle } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import type { CitaDetalle, ListarCitasRespuesta, ProfesionalConsulta, ProfesionalesRespuesta } from "@/lib/types";

type Pestana = "proximas" | "historial" | "canceladas";
type ErrorLista = { tipo: "error"; mensaje: string; reintentarHasta: number | null };
type Lista =
  | { tipo: "cargando" }
  | { tipo: "exito"; respuesta: ListarCitasRespuesta; profesionales: Map<string, ProfesionalConsulta> }
  | ErrorLista;

const LIMITE = 50;
const ZONA = "America/Bogota";
const pestañas: [Pestana, string][] = [
  ["proximas", "Próximas"],
  ["historial", "Historial"],
  ["canceladas", "Canceladas"],
];

function interpretarError(error: unknown): ErrorLista | null {
  if (error instanceof ApiError && (error.esCambioContrasenaRequerido
    || (error.status === 401 && ["SESION_NO_VALIDA", "SESION_EXPIRADA"].includes(error.codigo)))) return null;
  return {
    tipo: "error",
    mensaje: error instanceof ApiError ? error.message : "No se pudieron cargar tus citas. Intenta de nuevo.",
    reintentarHasta: error instanceof ApiError && error.reintentarEn !== undefined
      ? Date.now() + error.reintentarEn * 1000 : null,
  };
}

function useReintento(hasta: number | null): number | undefined {
  const [ahora, setAhora] = useState(Date.now);
  useEffect(() => {
    if (hasta === null) return;
    const timer = window.setInterval(() => setAhora(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [hasta]);
  return hasta === null ? undefined : Math.max(0, Math.ceil((hasta - ahora) / 1000));
}

function formatear(instante: string, opciones: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("es-CO", { ...opciones, timeZone: ZONA }).format(new Date(instante));
}

function hora(cita: CitaDetalle): string {
  const formato = new Intl.DateTimeFormat("es-CO", {
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONA,
  });
  return `${formato.format(new Date(cita.inicio))} – ${formato.format(new Date(cita.fin))}`;
}

function pertenece(cita: CitaDetalle, pestana: Pestana, ahora: number): boolean {
  if (pestana === "canceladas") return cita.estado === "cancelada";
  if (cita.estado !== "activa") return false;
  const pasada = Date.parse(cita.inicio) < ahora;
  return pestana === "historial" ? pasada : !pasada;
}

function Appointments({ onReschedule }: { onReschedule: () => void }) {
  const [pestana, setPestana] = useState<Pestana>("proximas");
  const [pagina, setPagina] = useState(1);
  const [intento, setIntento] = useState(0);
  const [lista, setLista] = useState<Lista>({ tipo: "cargando" });

  useEffect(() => {
    let vigente = true;
    setLista({ tipo: "cargando" });
    void Promise.allSettled([
      api.get<ListarCitasRespuesta>(`/citas?pagina=${pagina}&limite=${LIMITE}`),
      api.get<ProfesionalesRespuesta>("/profesionales"),
    ]).then(([citas, profesionales]) => {
      if (!vigente) return;
      if (citas.status === "rejected") {
        const error = interpretarError(citas.reason);
        if (error) setLista(error);
        return;
      }
      const catalogo = profesionales.status === "fulfilled" ? profesionales.value.profesionales : [];
      setLista({
        tipo: "exito",
        respuesta: citas.value,
        profesionales: new Map(catalogo.map((profesional) => [String(profesional.id), profesional])),
      });
    });
    return () => { vigente = false; };
  }, [pagina, intento]);

  const reintentarEn = useReintento(lista.tipo === "error" ? lista.reintentarHasta : null);
  if (lista.tipo === "cargando") return <><PageTitle eyebrow="Tu agenda" title="Mis citas" description="Consulta tus citas de bienestar." /><EstadoCarga mensaje="Cargando tus citas…" /></>;
  if (lista.tipo === "error") return <><PageTitle eyebrow="Tu agenda" title="Mis citas" description="Consulta tus citas de bienestar." /><EstadoError mensaje={lista.mensaje} onReintentar={() => setIntento((n) => n + 1)} reintentarEn={reintentarEn} /></>;

  const { respuesta, profesionales } = lista;
  const citas = respuesta.datos;
  const ahora = Date.now();
  const filtradas = citas.filter((cita) => pertenece(cita, pestana, ahora));
  const conteos = pestañas.map(([id]) => citas.filter((cita) => pertenece(cita, id, ahora)).length);
  const paginas = Math.ceil(respuesta.total / respuesta.limite);

  return (
    <>
      <PageTitle eyebrow="Tu agenda" title="Mis citas" description="Consulta tus citas de bienestar." />
      {respuesta.total === 0 ? (
        <EstadoVacio titulo="Todavía no tienes citas" mensaje="Cuando agendes una cita, aparecerá aquí."><Icon name="calendar" size={28} /></EstadoVacio>
      ) : (
        <>
          <div className="filter-tabs" role="tablist" aria-label="Filtrar citas">
            {pestañas.map(([id, etiqueta], i) => (
              <button type="button" role="tab" aria-selected={pestana === id} className={pestana === id ? "active" : ""} key={id} onClick={() => setPestana(id)}>
                {etiqueta} <span>{conteos[i]}</span>
              </button>
            ))}
          </div>
          <div className="list-stack">
            {filtradas.map((cita) => {
              const profesional = profesionales.get(String(cita.profesional_id));
              const psicologia = profesional?.especialidad === "psicologia";
              const diaMes = formatear(cita.inicio, { day: "2-digit", month: "short" }).replace(".", "").split(" ");
              return (
                <article className="appointment-card" key={cita.id}>
                  <div className={`date-block ${psicologia ? "blue" : ""}`}><strong>{diaMes[0]}</strong><span>{diaMes[1]?.toLocaleUpperCase("es-CO")}</span></div>
                  <div className="appointment-info">
                    <div>
                      {profesional && <span className={`tag ${psicologia ? "blue" : ""}`}>{psicologia ? "Psicología" : "Odontología"}</span>}
                      <span className={`status ${cita.estado === "activa" ? "active" : ""}`}>{cita.estado === "activa" ? "Activa" : "Cancelada"}</span>
                    </div>
                    <h3>{profesional?.nombre_completo ?? `Profesional #${cita.profesional_id}`}</h3>
                    <p>{formatear(cita.inicio, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · <Icon name="clock" /> {hora(cita)}</p>
                  </div>
                  {cita.estado === "activa" && <div className="row-actions"><button type="button" className="btn secondary" onClick={onReschedule}>Agendar otra cita</button></div>}
                </article>
              );
            })}
            {filtradas.length === 0 && (
              <EstadoVacio
                titulo={pestana === "canceladas" ? "No hay citas canceladas en esta página" : pestana === "historial" ? "No hay citas en el historial de esta página" : "No hay citas próximas en esta página"}
                mensaje="Prueba otra pestaña o cambia de página."
              ><Icon name="calendar" size={28} /></EstadoVacio>
            )}
          </div>
          {respuesta.total > respuesta.limite && (
            <nav className="form-actions" aria-label="Paginación de citas">
              <button type="button" className="btn secondary" disabled={pagina <= 1} onClick={() => setPagina((n) => Math.max(1, n - 1))}>Página anterior</button>
              <span aria-live="polite">Página {pagina} de {paginas}</span>
              <button type="button" className="btn secondary" disabled={pagina >= paginas} onClick={() => setPagina((n) => n + 1)}>Página siguiente</button>
            </nav>
          )}
        </>
      )}
    </>
  );
}

export default Appointments;
