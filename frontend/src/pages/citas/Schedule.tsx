import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { EstadoCarga, EstadoError, EstadoVacio, Icon, Field, PageTitle } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useEnfoqueAlCambiar } from "@/lib/pantalla";
import type {
  DisponibilidadProfesionalRespuesta,
  CrearCitaPayload,
  CrearCitaRespuesta,
  EspecialidadProfesional,
  EspecialidadesRespuesta,
  ProfesionalConsulta,
  ProfesionalesRespuesta,
  Role,
  UsuarioEncontrado,
} from "@/lib/types";

const ZONA_BOGOTA = "America/Bogota";
const HORAS_POSIBLES = Array.from({ length: 10 }, (_, indice) => `${indice + 10}:00`);
const ETIQUETAS_ESPECIALIDAD: Record<EspecialidadProfesional, string> = {
  psicologia: "Psicología",
  odontologia: "Odontología",
};

type EstadoErrorSolicitud = {
  tipo: "error";
  mensaje: string;
  reintentarHasta: number | null;
  codigo?: string;
};

type EstadoSolicitud<T> =
  | { tipo: "inactivo" }
  | { tipo: "cargando" }
  | { tipo: "exito"; datos: T }
  | EstadoErrorSolicitud;

type EstadoConfirmacion =
  | { tipo: "inactivo" }
  | { tipo: "enviando" }
  | { tipo: "exito"; mensaje: string }
  | EstadoErrorSolicitud;

function etiquetaEspecialidad(especialidad: string): string {
  const conocida = ETIQUETAS_ESPECIALIDAD[especialidad as EspecialidadProfesional];
  if (conocida) return conocida;
  return especialidad.replace(/[_-]+/g, " ").replace(/^\p{L}/u, (letra) => letra.toLocaleUpperCase("es-CO"));
}

function errorDeSolicitud(error: unknown, mensajeAlternativo: string): EstadoErrorSolicitud | null {
  if (error instanceof ApiError && error.esCambioContrasenaRequerido) return null;
  const reintentarHasta = error instanceof ApiError && error.reintentarEn !== undefined
    ? Date.now() + error.reintentarEn * 1000
    : null;
  return {
    tipo: "error",
    mensaje: error instanceof ApiError ? error.message : mensajeAlternativo,
    reintentarHasta,
    ...(error instanceof ApiError ? { codigo: error.codigo } : {}),
  };
}

function useSegundosParaReintento(reintentarHasta: number | null): number | undefined {
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    if (reintentarHasta === null) return;
    const actualizar = () => setAhora(Date.now());
    actualizar();
    const intervalo = window.setInterval(actualizar, 250);
    return () => window.clearInterval(intervalo);
  }, [reintentarHasta]);

  return reintentarHasta === null
    ? undefined
    : Math.max(0, Math.ceil((reintentarHasta - ahora) / 1000));
}

function ErrorSolicitud({
  estado,
  onReintentar,
}: {
  estado: EstadoErrorSolicitud;
  onReintentar: () => void;
}) {
  const reintentarEn = useSegundosParaReintento(estado.reintentarHasta);
  return <EstadoError mensaje={estado.mensaje} onReintentar={onReintentar} reintentarEn={reintentarEn} />;
}

function fechaHoyBogota(): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_BOGOTA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const valor = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? "";
  return `${valor("year")}-${valor("month")}-${valor("day")}`;
}

function fechaParaFormato(fecha: string): Date {
  return new Date(`${fecha}T12:00:00-05:00`);
}

function formatearFecha(fecha: string, opciones: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("es-CO", { ...opciones, timeZone: ZONA_BOGOTA })
    .format(fechaParaFormato(fecha));
}

function formatearHoraBogota(fecha: string, hora: string): string {
  const instante = new Date(`${fecha}T${hora}:00-05:00`);
  return new Intl.DateTimeFormat("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: ZONA_BOGOTA,
  }).format(instante);
}

function esDomingo(fecha: string): boolean {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay() === 0;
}

function mesDeFecha(fecha: string): { anio: number; mes: number } {
  const [anio, mes] = fecha.split("-").map(Number);
  return { anio, mes: mes - 1 };
}

const PASOS = ["Especialidad", "Profesional", "Fecha", "Hora"];

function Stepper({ step }: { step: number }) {
  return (
    <>
      <ol className="stepper" aria-label="Pasos para agendar">
        {PASOS.map((label, i) => (
          <li className={step >= i + 1 ? "done" : ""} aria-current={step === i + 1 ? "step" : undefined} key={label}>
            <span aria-hidden="true">{step > i + 1 ? <Icon name="check" size={16} /> : i + 1}</span>
            <small>{label}</small>
            {step > i + 1 && <span className="sr-only">completado</span>}
          </li>
        ))}
      </ol>
      <p className="stepper-actual" aria-hidden="true">Paso {step} de {PASOS.length}: {PASOS[step - 1]}</p>
    </>
  );
}

/** Con `titular`, un administrador agenda a nombre de esa persona y `aviso` dice por quién actúa. */
function Schedule({ role, onDone, titular, aviso }: {
  role: Role;
  onDone?: () => void;
  titular?: UsuarioEncontrado;
  aviso?: ReactNode;
}) {
  const [step, setStep] = useState(1);
  const [especialidad, setEspecialidad] = useState<EspecialidadProfesional | null>(null);
  const [profesional, setProfesional] = useState<ProfesionalConsulta | null>(null);
  const [time, setTime] = useState("");
  const [fecha, setFecha] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [estadoConfirmacion, setEstadoConfirmacion] = useState<EstadoConfirmacion>({ tipo: "inactivo" });
  const [intentoEspecialidades, setIntentoEspecialidades] = useState(0);
  const [intentoProfesionales, setIntentoProfesionales] = useState(0);
  const [intentoDisponibilidad, setIntentoDisponibilidad] = useState(0);
  const [estadoEspecialidades, setEstadoEspecialidades] = useState<EstadoSolicitud<EspecialidadProfesional[]>>({ tipo: "cargando" });
  const [estadoProfesionales, setEstadoProfesionales] = useState<EstadoSolicitud<ProfesionalConsulta[]>>({ tipo: "inactivo" });
  const [estadoDisponibilidad, setEstadoDisponibilidad] = useState<EstadoSolicitud<DisponibilidadProfesionalRespuesta>>({ tipo: "inactivo" });
  const hoy = fechaHoyBogota();
  const tarjeta = useRef<HTMLDivElement>(null);
  useEnfoqueAlCambiar(step, "h2", tarjeta);

  useEffect(() => {
    let vigente = true;
    setEstadoEspecialidades({ tipo: "cargando" });
    api.get<EspecialidadesRespuesta>("/especialidades")
      .then(({ especialidades }) => {
        if (vigente) setEstadoEspecialidades({ tipo: "exito", datos: especialidades });
      })
      .catch((error: unknown) => {
        const estadoError = errorDeSolicitud(error, "No se pudieron cargar las especialidades. Intenta de nuevo.");
        if (vigente && estadoError) setEstadoEspecialidades(estadoError);
      });
    return () => { vigente = false; };
  }, [intentoEspecialidades]);

  useEffect(() => {
    if (!especialidad) {
      setEstadoProfesionales({ tipo: "inactivo" });
      return;
    }
    let vigente = true;
    setEstadoProfesionales({ tipo: "cargando" });
    api.get<ProfesionalesRespuesta>(`/profesionales?especialidad=${encodeURIComponent(especialidad)}`)
      .then(({ profesionales }) => {
        if (vigente) setEstadoProfesionales({ tipo: "exito", datos: profesionales });
      })
      .catch((error: unknown) => {
        const estadoError = errorDeSolicitud(error, "No se pudieron cargar los profesionales. Intenta de nuevo.");
        if (vigente && estadoError) setEstadoProfesionales(estadoError);
      });
    return () => { vigente = false; };
  }, [especialidad, intentoProfesionales]);

  useEffect(() => {
    if (!profesional || !fecha) {
      setEstadoDisponibilidad({ tipo: "inactivo" });
      return;
    }
    let vigente = true;
    setEstadoDisponibilidad({ tipo: "cargando" });
    const ruta = `/profesionales/${encodeURIComponent(profesional.id)}/disponibilidad?fecha=${encodeURIComponent(fecha)}`;
    api.get<DisponibilidadProfesionalRespuesta>(ruta)
      .then((disponibilidad) => {
        if (vigente) setEstadoDisponibilidad({ tipo: "exito", datos: disponibilidad });
      })
      .catch((error: unknown) => {
        const estadoError = errorDeSolicitud(error, "No se pudo cargar la disponibilidad. Intenta de nuevo.");
        if (vigente && estadoError) setEstadoDisponibilidad(estadoError);
      });
    return () => { vigente = false; };
  }, [profesional?.id, fecha, intentoDisponibilidad]);

  const seleccionarEspecialidad = (seleccionada: EspecialidadProfesional) => {
    setEspecialidad(seleccionada);
    setProfesional(null);
    setFecha(null);
    setTime("");
    setEstadoConfirmacion({ tipo: "inactivo" });
    setEstadoDisponibilidad({ tipo: "inactivo" });
  };

  const seleccionarProfesional = (seleccionado: ProfesionalConsulta) => {
    setProfesional(seleccionado);
    setTime("");
    setEstadoConfirmacion({ tipo: "inactivo" });
    setEstadoDisponibilidad({ tipo: "inactivo" });
  };

  const seleccionarFecha = (seleccionada: string) => {
    setFecha(seleccionada);
    setTime("");
    setEstadoConfirmacion({ tipo: "inactivo" });
    setEstadoDisponibilidad({ tipo: "cargando" });
  };

  const confirmarCita = async () => {
    if (
      !especialidad
      || !profesional
      || !fecha
      || !time
      || estadoDisponibilidad.tipo !== "exito"
      || !estadoDisponibilidad.datos.horarios.includes(time)
    ) {
      return;
    }

    const [hora, minutos] = time.split(":");
    const horaBogota = `${hora.padStart(2, "0")}:${minutos.padStart(2, "0")}`;
    const motivoLimpio = motivo.trim();
    const payload: CrearCitaPayload = {
      ...(titular ? { titular_id: titular.id } : {}),
      profesional_id: profesional.id,
      inicio: `${fecha}T${horaBogota}:00-05:00`,
      ...(motivoLimpio ? { motivo: motivoLimpio } : {}),
    };

    setEstadoConfirmacion({ tipo: "enviando" });
    try {
      await api.post<CrearCitaRespuesta>("/citas", payload);
      setEstadoConfirmacion({ tipo: "exito", mensaje: "Cita confirmada correctamente." });
      onDone?.();
    } catch (error: unknown) {
      const estadoError = errorDeSolicitud(error, "No se pudo confirmar la cita. Intenta de nuevo.");
      if (!estadoError) return;
      setEstadoConfirmacion(estadoError);
      if (estadoError.codigo === "CONFLICTO_HORARIO") {
        setTime("");
        setIntentoDisponibilidad((actual) => actual + 1);
      }
    }
  };

  const horarioSeleccionadoLibre = estadoDisponibilidad.tipo === "exito"
    && estadoDisponibilidad.datos.horarios.includes(time);
  const puedeConfirmar = Boolean(
    especialidad && profesional && fecha && time && horarioSeleccionadoLibre
  );

  return (
    <>
      <PageTitle eyebrow={role === "administrador" ? "Agendamiento administrativo" : "Nueva cita"} title={titular ? "Agendar por alguien" : "Agenda tu cita"} description={titular ? "Elige la atención y el horario para esta persona." : "Elige la atención y el horario que mejor se adapte a ti."} />
      {aviso}
      <Stepper step={step} />
      <div className="surface schedule-card" ref={tarjeta}>
        {step === 1 && <>
          <h2>{titular ? "¿Qué atención necesita?" : "¿Qué atención necesitas?"}</h2>
          <p className="muted">Selecciona una especialidad para continuar.</p>
          {estadoEspecialidades.tipo === "cargando" && <EstadoCarga mensaje="Cargando especialidades…" />}
          {estadoEspecialidades.tipo === "error" && <ErrorSolicitud estado={estadoEspecialidades} onReintentar={() => setIntentoEspecialidades((actual) => actual + 1)} />}
          {estadoEspecialidades.tipo === "exito" && estadoEspecialidades.datos.length === 0 && <EstadoVacio nivel={3} titulo="Sin especialidades" mensaje="No hay especialidades disponibles por ahora." />}
          {estadoEspecialidades.tipo === "exito" && estadoEspecialidades.datos.length > 0 && (
            <div className="choice-grid">
              {estadoEspecialidades.datos.map((item) => (
                <button
                  type="button"
                  aria-pressed={especialidad === item}
                  className={`choice ${especialidad === item ? "selected" : ""}`}
                  onClick={() => seleccionarEspecialidad(item)}
                  key={item}
                >
                  <span className="choice-art" aria-hidden="true">{item === "psicologia" ? "PSI" : item === "odontologia" ? "ODO" : ""}</span>
                  <span><strong>{etiquetaEspecialidad(item)}</strong></span>
                  <span className="radio" aria-hidden="true">{especialidad === item && <i />}</span>
                </button>
              ))}
            </div>
          )}
        </>}
        {step === 2 && <>
          <h2>Elige al profesional</h2>
          <p className="muted">Profesionales disponibles en {especialidad ? etiquetaEspecialidad(especialidad).toLocaleLowerCase("es-CO") : "la especialidad seleccionada"}.</p>
          {estadoProfesionales.tipo === "cargando" && <EstadoCarga mensaje="Cargando profesionales…" />}
          {estadoProfesionales.tipo === "error" && <ErrorSolicitud estado={estadoProfesionales} onReintentar={() => setIntentoProfesionales((actual) => actual + 1)} />}
          {estadoProfesionales.tipo === "exito" && estadoProfesionales.datos.length === 0 && <EstadoVacio nivel={3} titulo="Sin profesionales" mensaje="No hay profesionales activos para esta especialidad."
            accion={<button type="button" className="btn secondary" onClick={() => setStep(1)}>Elegir otra especialidad</button>} />}
          {estadoProfesionales.tipo === "exito" && estadoProfesionales.datos.length > 0 && (
            <div className="professional-list">
              {estadoProfesionales.datos.map((item) => (
                <button
                  type="button"
                  aria-pressed={profesional?.id === item.id}
                  className={`professional-row ${profesional?.id === item.id ? "selected" : ""}`}
                  onClick={() => seleccionarProfesional(item)}
                  key={item.id}
                >
                  <span className="avatar pale" aria-hidden="true">{item.nombre_completo.split(/\s+/).map((parte) => parte[0]).slice(0, 2).join("")}</span>
                  <span><strong>{item.nombre_completo}</strong></span>
                  <span className="radio" aria-hidden="true">{profesional?.id === item.id && <i />}</span>
                </button>
              ))}
            </div>
          )}
          {role === "profesional" && <p className="info-note">No puedes agendar una cita contigo mismo como profesional.</p>}
        </>}
        {step === 3 && <>
          <h2>Selecciona una fecha</h2>
          <p className="muted">La atención es de lunes a sábado, de 10:00 a 20:00. Los domingos y los días que ya pasaron no se pueden elegir.</p>
          <Calendar selected={fecha} onSelect={seleccionarFecha} hoy={hoy} />
        </>}
        {step === 4 && <>
          <h2>Selecciona una hora</h2>
          {fecha && <p className="muted">{formatearFecha(fecha, { weekday: "long", day: "numeric", month: "long" })} · citas de 1 hora.</p>}
          {estadoDisponibilidad.tipo === "cargando" && <EstadoCarga mensaje="Cargando horas libres…" />}
          {estadoDisponibilidad.tipo === "error" && <ErrorSolicitud estado={estadoDisponibilidad} onReintentar={() => setIntentoDisponibilidad((actual) => actual + 1)} />}
          {estadoDisponibilidad.tipo === "exito" && estadoDisponibilidad.datos.horarios.length === 0 && <EstadoVacio nivel={3} titulo="Sin horas libres" mensaje="No hay horas disponibles para esta fecha. Selecciona otra fecha."
            accion={<button type="button" className="btn secondary" onClick={() => setStep(3)}>Elegir otra fecha</button>} />}
          {estadoDisponibilidad.tipo === "exito" && estadoDisponibilidad.datos.horarios.length > 0 && (
            <div className="time-grid">
              {HORAS_POSIBLES.map((hora) => {
                const libre = estadoDisponibilidad.datos.horarios.includes(hora);
                const etiquetaHora = fecha ? formatearHoraBogota(fecha, hora) : hora;
                return (
                  <button
                    type="button"
                    disabled={!libre}
                    aria-label={`${etiquetaHora} · ${libre ? "Disponible" : "Ocupado"}`}
                    aria-pressed={libre && time === hora}
                    className={time === hora ? "selected" : ""}
                    onClick={() => {
                      setTime(hora);
                      setEstadoConfirmacion({ tipo: "inactivo" });
                    }}
                    key={hora}
                  >
                    <strong>{etiquetaHora}</strong>
                    <small>{libre ? "Disponible" : "Ocupado"}</small>
                  </button>
                );
              })}
            </div>
          )}
          <Field label="Motivo de la cita (opcional)" help={titular ? "El profesional que atenderá la cita y el personal administrativo autorizado pueden ver esta información." : "El profesional que te atenderá y el personal administrativo autorizado pueden ver esta información."}>
            <textarea
              maxLength={500}
              placeholder={titular ? "Describe brevemente el motivo" : "Cuéntale brevemente cómo puede acompañarte"}
              value={motivo}
              onChange={(event) => setMotivo(event.target.value)}
            />
          </Field>
          {time && fecha && profesional && especialidad && (
            <section className="modal-summary resumen-cita" aria-labelledby="resumen-cita">
              <h3 id="resumen-cita">Revisa antes de confirmar</h3>
              <dl>
                {titular && <div><dt>Persona</dt><dd>{titular.nombre_completo}</dd></div>}
                <div><dt>Atención</dt><dd>{etiquetaEspecialidad(especialidad)}</dd></div>
                <div><dt>Profesional</dt><dd>{profesional.nombre_completo}</dd></div>
                <div><dt>Fecha</dt><dd>{formatearFecha(fecha, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</dd></div>
                <div><dt>Hora</dt><dd>{formatearHoraBogota(fecha, time)}, dura 1 hora</dd></div>
              </dl>
              <p>Para cambiar un dato usa el botón Atrás.</p>
            </section>
          )}
          {estadoConfirmacion.tipo === "error" && (
            estadoConfirmacion.codigo === "CONFLICTO_HORARIO"
              ? <div className="error-state" role="alert"><p>{estadoConfirmacion.mensaje}</p></div>
              : <ErrorSolicitud estado={estadoConfirmacion} onReintentar={() => { void confirmarCita(); }} />
          )}
          {estadoConfirmacion.tipo === "enviando" && <p role="status">Confirmando cita…</p>}
          {estadoConfirmacion.tipo === "exito" && <p className="info-note" role="status">{estadoConfirmacion.mensaje}</p>}
        </>}
        <div className="form-actions">
          <button type="button" className="btn secondary" disabled={step === 1} onClick={() => setStep(step - 1)}><Icon name="back" /> Atrás</button>
          <button
            type="button"
            className="btn primary"
            disabled={step === 4
              ? !puedeConfirmar || estadoConfirmacion.tipo === "enviando" || estadoConfirmacion.tipo === "exito"
              : (step === 1 && !especialidad) || (step === 2 && !profesional) || (step === 3 && !fecha)}
            onClick={() => {
              if (step === 4) {
                void confirmarCita();
              } else {
                setStep(step + 1);
              }
            }}
          >
            {step === 4
              ? estadoConfirmacion.tipo === "enviando" ? "Confirmando…" : "Confirmar cita"
              : "Continuar"} <Icon name={step === 4 ? "check" : "arrow"} />
          </button>
        </div>
      </div>
    </>
  );
}

function Calendar({ selected, onSelect, hoy }: { selected: string | null; onSelect: (fecha: string) => void; hoy: string }) {
  const [mes, setMes] = useState(() => mesDeFecha(fechaHoyBogota()));
  const primerDia = new Date(Date.UTC(mes.anio, mes.mes, 1)).getUTCDay();
  const desplazamientoLunes = (primerDia + 6) % 7;
  const diasDelMes = new Date(Date.UTC(mes.anio, mes.mes + 1, 0)).getUTCDate();
  const primerDiaDelMes = `${mes.anio}-${String(mes.mes + 1).padStart(2, "0")}-01`;
  const nombreMes = formatearFecha(primerDiaDelMes, { month: "long", year: "numeric" });
  const cambiarMes = (cantidad: number) => {
    const nuevaFecha = new Date(Date.UTC(mes.anio, mes.mes + cantidad, 1));
    setMes({ anio: nuevaFecha.getUTCFullYear(), mes: nuevaFecha.getUTCMonth() });
  };

  return (
    <div className="calendar-card">
      <div className="calendar-nav">
        <button type="button" className="icon-button" aria-label="Mes anterior" onClick={() => cambiarMes(-1)}><Icon name="back" /></button>
        <strong className="calendar-month">{nombreMes}</strong>
        <button type="button" className="icon-button" aria-label="Mes siguiente" onClick={() => cambiarMes(1)}><Icon name="arrow" /></button>
      </div>
      <div className="calendar-grid">
        {["L", "M", "M", "J", "V", "S", "D"].map((dia, indice) => <b key={indice}>{dia}</b>)}
        {Array.from({ length: desplazamientoLunes }, (_, indice) => <span aria-hidden="true" key={`vacio-${indice}`} />)}
        {Array.from({ length: diasDelMes }, (_, indice) => indice + 1).map((dia) => {
          const fechaDelDia = `${mes.anio}-${String(mes.mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
          const deshabilitada = fechaDelDia < hoy || esDomingo(fechaDelDia);
          return (
            <button
              type="button"
              aria-label={formatearFecha(fechaDelDia, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              aria-pressed={selected === fechaDelDia}
              key={fechaDelDia}
              disabled={deshabilitada}
              className={selected === fechaDelDia ? "selected" : ""}
              onClick={() => onSelect(fechaDelDia)}
            >
              {dia}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default Schedule;
