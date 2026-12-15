import { useEffect, useRef, useState } from "react";
import { EstadoCarga, EstadoError, Field, Icon, PageTitle } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { devolverFoco } from "@/lib/pantalla";
import { fechaActualBogota } from "@/lib/validadores";
import type {
  CancelarCitaPayload,
  CancelarCitaRespuesta,
  CronogramaCita,
  CronogramaRespuesta,
  DetalleCitaProfesionalRespuesta,
  DisponibilidadProfesionalRespuesta,
  ReprogramarCitaPayload,
  ReprogramarCitaRespuesta,
} from "@/lib/types";

const ZONA = "America/Bogota";
const HORAS = Array.from({ length: 10 }, (_, indice) => `${indice + 10}:00`);
type Solicitud<T> = { tipo: "cargando" } | { tipo: "exito"; datos: T } | {
  tipo: "error"; mensaje: string; reintentarHasta: number | null;
};

function fechaEnBogota(fecha: Date): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(fecha);
  const valores = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return `${valores.year}-${valores.month}-${valores.day}`;
}

function sumarDias(fecha: string, dias: number): string {
  const resultado = new Date(`${fecha}T00:00:00Z`);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
}

function fechaLegible(fecha: string, opciones: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("es-CO", { ...opciones, timeZone: ZONA })
    .format(new Date(`${fecha}T12:00:00-05:00`));
}

function fechaHoraLegible(instante: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "long", timeStyle: "short", timeZone: ZONA,
  }).format(new Date(instante));
}

function fechaCita(instante: string): string {
  return fechaEnBogota(new Date(instante));
}

function horaCita(instante: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONA,
  }).format(new Date(instante));
}

function mensajeError(error: unknown, alternativo: string) {
  if (error instanceof ApiError && (error.esCambioContrasenaRequerido
    || (error.status === 401 && ["SESION_NO_VALIDA", "SESION_EXPIRADA"].includes(error.codigo)))) return null;
  return {
    tipo: "error" as const,
    mensaje: error instanceof ApiError ? error.message : alternativo,
    reintentarHasta: error instanceof ApiError && error.reintentarEn !== undefined
      ? Date.now() + error.reintentarEn * 1000 : null,
  };
}

function usarReintento(hasta: number | null): number | undefined {
  const [ahora, setAhora] = useState(Date.now);
  useEffect(() => {
    if (hasta === null) return;
    const timer = window.setInterval(() => setAhora(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [hasta]);
  return hasta === null ? undefined : Math.max(0, Math.ceil((hasta - ahora) / 1000));
}

function SemanaGrid() {
  const hoy = fechaEnBogota(new Date());
  const [desplazamiento, setDesplazamiento] = useState(0);
  const [intento, setIntento] = useState(0);
  const [cronograma, setCronograma] = useState<Solicitud<CronogramaCita[]>>({ tipo: "cargando" });
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const [intentoDetalle, setIntentoDetalle] = useState(0);
  const [detalle, setDetalle] = useState<Solicitud<CronogramaCita> | { tipo: "inactivo" }>({ tipo: "inactivo" });
  const [accion, setAccion] = useState<"reprogramar" | "cancelar" | null>(null);
  const [nuevaFecha, setNuevaFecha] = useState("");
  const [nuevaHora, setNuevaHora] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<{ mensaje: string; reintentarHasta: number | null } | null>(null);
  const [confirmacion, setConfirmacion] = useState("");
  const [horasLibres, setHorasLibres] = useState<string[] | null>(null);
  const citaOrigen = useRef<HTMLButtonElement | null>(null);
  const tituloDetalle = useRef<HTMLHeadingElement>(null);
  const semanaCargada = useRef("");
  const lunes = sumarDias(hoy, -((new Date(`${hoy}T00:00:00Z`).getUTCDay() + 6) % 7) + desplazamiento * 7);
  const domingo = sumarDias(lunes, 6);

  useEffect(() => {
    let vigente = true;
    // Al recargar la misma semana tras una acción se conserva la grilla, para no quitar el detalle ni el foco.
    setCronograma((actual) => actual.tipo === "exito" && semanaCargada.current === lunes ? actual : { tipo: "cargando" });
    api.get<CronogramaRespuesta>(`/cronograma?desde=${lunes}&hasta=${domingo}`)
      .then(({ citas }) => { 
        if (!vigente) return;
        semanaCargada.current = lunes;
        setCronograma({ tipo: "exito", datos: citas });
      })
      .catch((error: unknown) => {
        const estado = mensajeError(error, "No se pudo cargar el cronograma. Intenta de nuevo.");
        if (vigente && estado) setCronograma(estado);
      });
    return () => { vigente = false; };
  }, [lunes, domingo, intento]);

  useEffect(() => {
    if (seleccionada === null) {
      setDetalle({ tipo: "inactivo" });
      return;
    }
    let vigente = true;
    setDetalle({ tipo: "cargando" });
    api.get<DetalleCitaProfesionalRespuesta>(`/citas/${encodeURIComponent(seleccionada)}`)
      .then(({ cita }) => { if (vigente) setDetalle({ tipo: "exito", datos: cita }); })
      .catch((error: unknown) => {
        const estado = mensajeError(error, "No se pudo cargar el detalle. Intenta de nuevo.");
        if (vigente && estado) setDetalle(estado);
      });
    return () => { vigente = false; };
  }, [seleccionada, intentoDetalle]);

  useEffect(() => {
    if (seleccionada !== null) tituloDetalle.current?.focus();
  }, [seleccionada]);

  const profesionalId = detalle.tipo === "exito" ? detalle.datos.profesional_id : null;
  useEffect(() => {
    setHorasLibres(null);
    if (accion !== "reprogramar" || profesionalId === null || !nuevaFecha) return;
    let vigente = true;
    api.get<DisponibilidadProfesionalRespuesta>(
      `/profesionales/${encodeURIComponent(String(profesionalId))}/disponibilidad?fecha=${encodeURIComponent(nuevaFecha)}`,
    ).then(({ horarios }) => { if (vigente) setHorasLibres(horarios); })
      .catch(() => { /* Es una ayuda: el servidor revisa el horario al guardar. */ });
    return () => { vigente = false; };
  }, [accion, profesionalId, nuevaFecha]);

  const ayudaHora = !horasLibres ? "Hora en punto, de 10:00 a 19:00."
    : horasLibres.length ? `Horas libres ese día: ${horasLibres.join(", ")}.` : "Ese día no quedan horas libres. Elige otra fecha.";
  const esperaCronograma = usarReintento(cronograma.tipo === "error" ? cronograma.reintentarHasta : null);
  const esperaDetalle = usarReintento(detalle.tipo === "error" ? detalle.reintentarHasta : null);
  const esperaAccion = usarReintento(errorAccion?.reintentarHasta ?? null);
  const citas = cronograma.tipo === "exito" ? cronograma.datos : [];
  const seleccion = detalle.tipo === "exito" ? detalle.datos : null;

  async function enviarAccion(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const motivoLimpio = motivo.trim();
    if (!motivoLimpio || motivoLimpio.length > 500) {
      setErrorAccion({ mensaje: "Escribe un motivo de 1 a 500 caracteres.", reintentarHasta: null });
      return;
    }
    if (!seleccion || !accion) return;
    setEnviando(true);
    setErrorAccion(null);
    setConfirmacion("");
    try {
      const respuesta = accion === "reprogramar"
        ? await api.patch<ReprogramarCitaRespuesta>(
          `/citas/${encodeURIComponent(String(seleccion.id))}/reprogramar`,
          { inicio: `${nuevaFecha}T${nuevaHora}:00-05:00`, motivo: motivoLimpio } satisfies ReprogramarCitaPayload,
        )
        : await api.post<CancelarCitaRespuesta>(
          `/citas/${encodeURIComponent(String(seleccion.id))}/cancelacion`,
          { motivo: motivoLimpio } satisfies CancelarCitaPayload,
        );
      setDetalle({ tipo: "exito", datos: respuesta.cita });
      setAccion(null);
      setMotivo("");
      // El formulario desaparece: el foco pasa al detalle actualizado.
      tituloDetalle.current?.focus();
      setConfirmacion(accion === "reprogramar" ? "La cita fue reprogramada." : "La cita fue cancelada.");
      setIntento((n) => n + 1);
    } catch (error: unknown) {
      const estado = mensajeError(error, "No se pudo completar la acción. Intenta de nuevo.");
      if (estado) setErrorAccion(estado);
    } finally {
      setEnviando(false);
    }
  }

  return <>
    <PageTitle eyebrow="Agenda profesional" title="Cronograma semanal" description="Consulta las citas asignadas a tu perfil." />
    <div className="schedule-toolbar">
      <div>
        <button type="button" className="icon-button" aria-label="Semana anterior" onClick={() => setDesplazamiento((n) => n - 1)}><Icon name="back" /></button>
        <strong aria-live="polite">{fechaLegible(lunes, { day: "numeric" })} – {fechaLegible(domingo, { day: "numeric", month: "long", year: "numeric" })}</strong>
        <button type="button" className="icon-button" aria-label="Semana siguiente" onClick={() => setDesplazamiento((n) => n + 1)}><Icon name="arrow" /></button>
      </div>
      <button type="button" className="btn secondary" onClick={() => setDesplazamiento(0)}>Hoy</button>
    </div>
    {cronograma.tipo === "cargando" && <EstadoCarga mensaje="Cargando el cronograma…" />}
    {cronograma.tipo === "error" && (
      <EstadoError mensaje={cronograma.mensaje} onReintentar={() => setIntento((n) => n + 1)} reintentarEn={esperaCronograma} />
    )}
    {cronograma.tipo === "exito" && <p className="muted" role={citas.length ? undefined : "status"}>
      {citas.length ? "Elige una cita para ver su detalle." : "No hay citas esta semana."}
    </p>}
    {cronograma.tipo === "exito" && <div className="pro-layout">
      {/* Recibe foco para poder desplazarla con las flechas cuando no cabe completa. */}
      <div className="week-grid" role="region" aria-label="Citas de la semana" tabIndex={0}>
        <div />
        <div className="day-head">{Array.from({ length: 7 }, (_, indice) => sumarDias(lunes, indice)).map((fecha) => (
          <span className={fecha === hoy ? "today" : ""} aria-current={fecha === hoy ? "date" : undefined} key={fecha}>
            {fechaLegible(fecha, { weekday: "short", day: "numeric" })}{fecha === hoy && <b>Hoy</b>}
          </span>
        ))}</div>
        {HORAS.map((hora) => <div className="week-row" key={hora}>
          <span className="hour">{hora}</span>
          {Array.from({ length: 7 }, (_, indice) => sumarDias(lunes, indice)).map((fecha) => (
            <div className="slot" key={fecha}>{citas.filter((cita) => fechaCita(cita.inicio) === fecha && horaCita(cita.inicio) === hora).map((cita) => (
              <button type="button" className="booking" key={cita.id} onClick={(evento) => {
                citaOrigen.current = evento.currentTarget;
                setIntentoDetalle(0);
                setSeleccionada(String(cita.id));
              }}>
                <strong>{cita.paciente_nombre}</strong>
                <span className="sr-only">{fechaLegible(fecha, { weekday: "long", day: "numeric", month: "long" })}, {hora}. </span>
                <small>{cita.estado === "activa" ? "Activa" : "Cancelada"}{cita.motivo ? ` · ${cita.motivo}` : ""}</small>
              </button>
            ))}</div>
          ))}
        </div>)}
      </div>
      {seleccionada !== null && <aside className="consult-panel" aria-labelledby="detalle-cita">
        <div className="consult-head"><h2 ref={tituloDetalle} className="tag" id="detalle-cita" tabIndex={-1}>Detalle de cita</h2>
          <button type="button" className="icon-button" aria-label="Cerrar detalles de la cita" onClick={() => {
            setSeleccionada(null);
            setAccion(null);
            setConfirmacion("");
            devolverFoco(citaOrigen.current);
          }}><Icon name="close" /></button>
        </div>
        {detalle.tipo === "cargando" && <EstadoCarga mensaje="Cargando detalles…" />}
        {detalle.tipo === "error" && <EstadoError mensaje={detalle.mensaje} onReintentar={() => setIntentoDetalle((n) => n + 1)} reintentarEn={esperaDetalle} />}
        {seleccion && <dl>
          <div><dt>Identificador</dt><dd>{seleccion.id}</dd></div>
          <div><dt>Paciente</dt><dd>{seleccion.paciente_nombre}</dd></div>
          <div><dt>Fecha y horario (Bogotá)</dt><dd>{fechaLegible(fechaCita(seleccion.inicio), {
            weekday: "long", day: "numeric", month: "long", year: "numeric",
          })} · {horaCita(seleccion.inicio)} – {horaCita(seleccion.fin)}</dd></div>
          <div><dt>Motivo</dt><dd>{seleccion.motivo || "No se indicó un motivo."}</dd></div>
          <div><dt>Estado</dt><dd>{seleccion.estado === "activa" ? "Activa" : "Cancelada"}</dd></div>
          <div><dt>Origen</dt><dd>{seleccion.origen === "autogestion" ? "Autogestión" : "Administrativa"}</dd></div>
          <div><dt>Creada</dt><dd>{fechaHoraLegible(seleccion.creado_en)}</dd></div>
          {seleccion.estado === "cancelada" && <>
            <div><dt>Fecha de cancelación</dt><dd>{seleccion.cancelada_en ? fechaHoraLegible(seleccion.cancelada_en) : "No disponible"}</dd></div>
            <div><dt>Motivo de cancelación</dt><dd>{seleccion.motivo_cancelacion || "No se indicó un motivo."}</dd></div>
          </>}
        </dl>}
        {confirmacion && <p className="feedback-note" role="status">{confirmacion}</p>}
        {seleccion?.estado === "activa" && <>
          {!accion && <div className="form-actions">
            <button type="button" className="btn secondary" onClick={() => {
              setNuevaFecha(fechaCita(seleccion.inicio));
              setNuevaHora(horaCita(seleccion.inicio));
              setMotivo("");
              setErrorAccion(null);
              setAccion("reprogramar");
            }}>Reprogramar</button>
            <button type="button" className="btn text-danger" onClick={() => {
              setMotivo("");
              setErrorAccion(null);
              setAccion("cancelar");
            }}>Cancelar cita</button>
          </div>}
          {accion && <form onSubmit={enviarAccion}>
            {accion === "reprogramar" && <>
              <Field label="Nueva fecha"><input type="date" required min={fechaActualBogota(new Date())} value={nuevaFecha} onChange={(evento) => setNuevaFecha(evento.target.value)} /></Field>
              <Field label="Nueva hora de inicio (Bogotá)" help={ayudaHora}><input type="time" required min="10:00" max="19:00" step={3600} value={nuevaHora} onChange={(evento) => setNuevaHora(evento.target.value)} /></Field>
            </>}
            <Field label={accion === "cancelar" ? "Motivo de cancelación" : "Motivo de reprogramación"} help="Obligatorio, de 1 a 500 caracteres.">
              <textarea required minLength={1} maxLength={500} value={motivo} onChange={(evento) => setMotivo(evento.target.value)} />
            </Field>
            {errorAccion && <div className="error-note" role="alert">
              <p>{errorAccion.mensaje}</p>
              {esperaAccion !== undefined && esperaAccion > 0 && <p role="status" aria-live="off">Podrás reintentar en {esperaAccion} s.</p>}
            </div>}
            <div className="form-actions">
              <button type="button" className="btn secondary" disabled={enviando} onClick={() => {
                setAccion(null);
                setErrorAccion(null);
              }}>Volver</button>
              <button type="submit" className={accion === "cancelar" ? "btn text-danger" : "btn primary"} disabled={enviando || (esperaAccion !== undefined && esperaAccion > 0)}>
                {enviando ? "Guardando…" : accion === "cancelar" ? "Confirmar cancelación" : "Guardar reprogramación"}
              </button>
            </div>
          </form>}
        </>}
      </aside>}
    </div>}
  </>;
}

export default SemanaGrid;
