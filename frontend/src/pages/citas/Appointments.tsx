import { useEffect, useState } from "react";
import { EstadoCarga, EstadoError, EstadoVacio, Icon, Modal, PageTitle } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import type {
  CitaDetalle,
  CancelarCitaRespuesta,
  DetalleCitaRespuesta,
  ListarCitasRespuesta,
  ProfesionalConsulta,
  ProfesionalesRespuesta,
} from "@/lib/types";

type Pestana = "proximas" | "historial" | "canceladas";
type ErrorLista = { tipo: "error"; mensaje: string; reintentarHasta: number | null };
type Lista =
  | { tipo: "cargando" }
  | { tipo: "exito"; respuesta: ListarCitasRespuesta; profesionales: Map<string, ProfesionalConsulta> }
  | ErrorLista;
type Detalle =
  | { tipo: "inactivo" | "cargando" }
  | { tipo: "exito"; cita: CitaDetalle }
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

function nombreProfesional(cita: CitaDetalle, profesionales: Map<string, ProfesionalConsulta>): string {
  return profesionales.get(String(cita.profesional_id))?.nombre_completo
    ?? `Profesional #${cita.profesional_id}`;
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
  const [citaSeleccionada, setCitaSeleccionada] = useState<string | null>(null);
  const [intentoDetalle, setIntentoDetalle] = useState(0);
  const [detalle, setDetalle] = useState<Detalle>({ tipo: "inactivo" });
  const [cancelacion, setCancelacion] = useState<{
    cita: CitaDetalle;
    motivo: string;
    enviando: boolean;
    error?: string;
    reintentarHasta?: number | null;
  } | null>(null);
  const [confirmacionCancelacion, setConfirmacionCancelacion] = useState("");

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

  useEffect(() => {
    if (citaSeleccionada === null) {
      setDetalle({ tipo: "inactivo" });
      return;
    }
    let vigente = true;
    setDetalle({ tipo: "cargando" });
    api.get<DetalleCitaRespuesta>(`/citas/${encodeURIComponent(citaSeleccionada)}`)
      .then(({ cita }) => {
        if (vigente) setDetalle({ tipo: "exito", cita });
      })
      .catch((error: unknown) => {
        const estadoError = interpretarError(error);
        if (vigente && estadoError) setDetalle(estadoError);
      });
    return () => { vigente = false; };
  }, [citaSeleccionada, intentoDetalle]);

  const reintentarEn = useReintento(lista.tipo === "error" ? lista.reintentarHasta : null);
  const reintentarDetalleEn = useReintento(
    detalle.tipo === "error" ? detalle.reintentarHasta : null,
  );
  const reintentarCancelacionEn = useReintento(cancelacion?.reintentarHasta ?? null);
  const confirmarCancelacion = async () => {
    if (!cancelacion) return;
    const motivo = cancelacion.motivo.trim();
    if (motivo.length < 1 || motivo.length > 500) return;
    setCancelacion({ ...cancelacion, enviando: true, error: undefined });
    try {
      const { cita } = await api.post<CancelarCitaRespuesta>(
        `/citas/${encodeURIComponent(cancelacion.cita.id)}/cancelacion`,
        { motivo },
      );
      setLista((actual) => actual.tipo === "exito" ? {
        ...actual,
        respuesta: {
          ...actual.respuesta,
          datos: actual.respuesta.datos.map((item) => String(item.id) === String(cita.id) ? cita : item),
        },
      } : actual);
      setPestana("canceladas");
      setConfirmacionCancelacion("La cita se canceló correctamente.");
      setCancelacion(null);
    } catch (error: unknown) {
      if (error instanceof ApiError && (
        error.esCambioContrasenaRequerido
        || (error.status === 401 && ["SESION_NO_VALIDA", "SESION_EXPIRADA"].includes(error.codigo))
      )) return;
      setCancelacion({
        ...cancelacion,
        enviando: false,
        error: error instanceof ApiError ? error.message : "No se pudo cancelar la cita. Intenta de nuevo.",
        reintentarHasta: error instanceof ApiError && error.reintentarEn !== undefined
          ? Date.now() + error.reintentarEn * 1000 : null,
      });
    }
  };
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
      {confirmacionCancelacion && <p className="info-note" role="status">{confirmacionCancelacion}</p>}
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
                    <h3>{nombreProfesional(cita, profesionales)}</h3>
                    <p>{formatear(cita.inicio, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · <Icon name="clock" /> {hora(cita)}</p>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => {
                        setIntentoDetalle(0);
                        setCitaSeleccionada(String(cita.id));
                      }}
                    >
                      Ver detalles
                    </button>
                    {cita.estado === "activa" && <>
                      <button type="button" className="btn secondary" onClick={onReschedule}>Agendar otra cita</button>
                      {Date.parse(cita.inicio) > ahora && <button
                        type="button"
                        className="btn text-danger"
                        onClick={() => {
                          setConfirmacionCancelacion("");
                          setCancelacion({ cita, motivo: "", enviando: false });
                        }}
                      >Cancelar cita</button>}
                    </>}
                  </div>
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
          {citaSeleccionada !== null && (
            <Modal title="Detalles de la cita" onClose={() => setCitaSeleccionada(null)}>
              {detalle.tipo === "cargando" && <EstadoCarga mensaje="Cargando detalles…" />}
              {detalle.tipo === "error" && (
                <EstadoError
                  mensaje={detalle.mensaje}
                  onReintentar={() => setIntentoDetalle((n) => n + 1)}
                  reintentarEn={reintentarDetalleEn}
                />
              )}
              {detalle.tipo === "exito" && (
                <dl className="modal-summary">
                  <div><dt>Profesional</dt><dd>{nombreProfesional(detalle.cita, profesionales)}</dd></div>
                  {profesionales.has(String(detalle.cita.profesional_id)) && (
                    <div>
                      <dt>Especialidad</dt>
                      <dd>{profesionales.get(String(detalle.cita.profesional_id))?.especialidad === "psicologia"
                        ? "Psicología" : "Odontología"}</dd>
                    </div>
                  )}
                  <div><dt>Fecha</dt><dd>{formatear(detalle.cita.inicio, {
                    weekday: "long", day: "numeric", month: "long", year: "numeric",
                  })}</dd></div>
                  <div><dt>Horario (Bogotá)</dt><dd>{hora(detalle.cita)}</dd></div>
                  <div><dt>Motivo</dt><dd>{detalle.cita.motivo || "No se indicó un motivo."}</dd></div>
                  <div><dt>Estado</dt><dd>{detalle.cita.estado === "activa" ? "Activa" : "Cancelada"}</dd></div>
                  <div><dt>Origen</dt><dd>{detalle.cita.origen === "autogestion" ? "Autogestión" : "Administrativa"}</dd></div>
                  <div><dt>Creada</dt><dd>{formatear(detalle.cita.creado_en, {
                    dateStyle: "long", timeStyle: "short",
                  })}</dd></div>
                  {detalle.cita.estado === "cancelada" && (
                    <>
                      <div><dt>Fecha de cancelación</dt><dd>{detalle.cita.cancelada_en
                        ? formatear(detalle.cita.cancelada_en, { dateStyle: "long", timeStyle: "short" })
                        : "No disponible"}</dd></div>
                      <div><dt>Motivo de cancelación</dt><dd>{detalle.cita.motivo_cancelacion || "No se indicó un motivo."}</dd></div>
                    </>
                  )}
                </dl>
              )}
            </Modal>
          )}
          {cancelacion && (
            <Modal
              title="Cancelar cita"
              onClose={() => {
                if (!cancelacion.enviando) setCancelacion(null);
              }}
            >
              <p>Confirma la cita que deseas cancelar:</p>
              <dl className="modal-summary">
                <div><dt>Profesional</dt><dd>{nombreProfesional(cancelacion.cita, profesionales)}</dd></div>
                <div><dt>Paciente</dt><dd>Paciente #{cancelacion.cita.paciente_id}</dd></div>
                <div><dt>Fecha y hora (Bogotá)</dt><dd>
                  {formatear(cancelacion.cita.inicio, { dateStyle: "long" })} · {hora(cancelacion.cita)}
                </dd></div>
              </dl>
              <label htmlFor="motivo-cancelacion">Motivo de cancelación</label>
              <textarea
                id="motivo-cancelacion"
                required
                aria-describedby="ayuda-motivo-cancelacion"
                value={cancelacion.motivo}
                onChange={(event) => setCancelacion({ ...cancelacion, motivo: event.target.value })}
              />
              <p id="ayuda-motivo-cancelacion">
                Escribe entre 1 y 500 caracteres después de quitar espacios. {cancelacion.motivo.trim().length}/500.
              </p>
              {cancelacion.error && <div role="alert" className="error-state">
                <p>{cancelacion.error}</p>
                {reintentarCancelacionEn !== undefined && reintentarCancelacionEn > 0
                  && <p role="status">Podrás reintentar en {reintentarCancelacionEn} s.</p>}
              </div>}
              <div className="form-actions">
                <button type="button" className="btn secondary" disabled={cancelacion.enviando}
                  onClick={() => setCancelacion(null)}>Volver</button>
                <button type="button" className="btn primary"
                  disabled={cancelacion.enviando || cancelacion.motivo.trim().length < 1
                    || cancelacion.motivo.trim().length > 500
                    || (reintentarCancelacionEn !== undefined && reintentarCancelacionEn > 0)}
                  onClick={() => { void confirmarCancelacion(); }}>
                  {cancelacion.enviando ? "Cancelando…" : "Confirmar cancelación"}
                </button>
              </div>
            </Modal>
          )}
        </>
      )}
    </>
  );
}

export default Appointments;
