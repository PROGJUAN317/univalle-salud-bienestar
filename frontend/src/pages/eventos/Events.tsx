import { useEffect, useRef, useState } from "react";
import {
  EstadoCarga,
  EstadoError,
  EstadoVacio,
  Icon,
  Field,
  PageTitle,
  Modal,
} from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fechaActualBogota } from "@/lib/validadores";
import type {
  Evento,
  EventoRespuesta,
  EventosRespuesta,
  InscripcionRespuesta,
  InscripcionesRespuesta,
} from "@/lib/types";

/** `rutaInscripciones`: de dónde leer las inscripciones propias para marcar "Ya inscrito" desde el inicio. */
function Events({ admin = false, rutaInscripciones }: { admin?: boolean; rutaInscripciones?: string }) {
  return admin ? <EventsAdmin /> : <EventsComunidad rutaInscripciones={rutaInscripciones} />;
}

function formatearFechaEvento(fechaHora: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(new Date(fechaHora));
}

function eventoYaOcurrio(fechaHora: string): boolean {
  return new Date(fechaHora).getTime() <= Date.now();
}

function fechaYHoraBogota(fechaHora: string) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(fechaHora));
  const valor = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? "";
  return {
    fecha: `${valor("year")}-${valor("month")}-${valor("day")}`,
    hora: `${valor("hour")}:${valor("minute")}`,
  };
}

type ParticipanteEvento = {
  id: string;
  nombre_completo: string;
  estado: "activa" | "cancelada";
};

type ParticipantesRespuesta = { participantes: ParticipanteEvento[] };

function EventsComunidad({ rutaInscripciones }: { rutaInscripciones?: string }) {
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState<
    | { tipo: "cargando" }
    | { tipo: "error"; mensaje: string }
    | { tipo: "exito"; eventos: Evento[] }
  >({ tipo: "cargando" });
  const [inscritos, setInscritos] = useState<Set<string>>(() => new Set());
  const [porConfirmar, setPorConfirmar] = useState<Evento | null>(null);
  const [inscribiendoId, setInscribiendoId] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [errorInscripcion, setErrorInscripcion] = useState("");
  const [esperaReintento, setEsperaReintento] = useState<number>();

  useEffect(() => {
    let vigente = true;
    setEstado({ tipo: "cargando" });

    api.get<EventosRespuesta>("/eventos")
      .then(({ eventos }) => {
        if (vigente) setEstado({ tipo: "exito", eventos });
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        const mensajeError = error instanceof ApiError
          ? error.message
          : "No se pudieron cargar los eventos. Intenta de nuevo.";
        setEstado({ tipo: "error", mensaje: mensajeError });
      });

    return () => {
      vigente = false;
    };
  }, [intento]);

  useEffect(() => {
    if (!rutaInscripciones) return;
    let vigente = true;
    api.get<InscripcionesRespuesta>(rutaInscripciones).then(({ inscripciones }) => {
      if (!vigente) return;
      const activas = inscripciones.filter(({ estado }) => estado === "activa").map(({ evento }) => evento.id);
      setInscritos((actuales) => new Set([...actuales, ...activas]));
    }).catch(() => {
      // Es solo una ayuda: sin ella los eventos se ven igual y el servidor rechaza los duplicados.
    });
    return () => { vigente = false; };
  }, [rutaInscripciones, intento]);

  async function inscribirse(evento: Evento) {
    if (inscribiendoId) return;

    setInscribiendoId(evento.id);
    setMensaje("");
    setErrorInscripcion("");
    setEsperaReintento(undefined);

    try {
      await api.post<InscripcionRespuesta>(
        `/eventos/${encodeURIComponent(evento.id)}/inscripciones`,
      );
      setInscritos((actuales) => new Set(actuales).add(evento.id));
      setEstado((actual) => actual.tipo === "exito"
        ? {
          ...actual,
          eventos: actual.eventos.map((item) => item.id === evento.id
            ? {
              ...item,
              cupos_ocupados: Math.min(item.cupos_ocupados + 1, item.cupos),
              cupos_restantes: Math.max(item.cupos_restantes - 1, 0),
            }
            : item),
        }
        : actual);
      setMensaje(`Tu inscripción a “${evento.nombre}” fue confirmada.`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return;

      if (error instanceof ApiError && error.status === 409) {
        if (error.codigo === "INSCRIPCION_DUPLICADA") {
          setInscritos((actuales) => new Set(actuales).add(evento.id));
        } else if (error.codigo === "CUPOS_AGOTADOS") {
          setEstado((actual) => actual.tipo === "exito"
            ? {
              ...actual,
              eventos: actual.eventos.map((item) => item.id === evento.id
                ? { ...item, cupos_ocupados: item.cupos, cupos_restantes: 0 }
                : item),
            }
            : actual);
        }
        const mensajeConflicto = error.codigo === "CUPOS_AGOTADOS"
          ? "Este evento ya no tiene cupos disponibles."
          : error.codigo === "INSCRIPCION_DUPLICADA"
            ? "Ya tienes una inscripción activa en este evento."
            : error.codigo === "EVENTO_NO_DISPONIBLE"
              ? evento.estado === "cancelado"
                ? "Este evento fue cancelado."
                : eventoYaOcurrio(evento.fecha_hora)
                  ? "Este evento ya ocurrió."
                  : error.message
              : error.message;
        setErrorInscripcion(mensajeConflicto);
        setEsperaReintento(error.reintentarEn);
        return;
      }

      setErrorInscripcion(
        error instanceof ApiError
          ? error.message
          : "No se pudo completar la inscripción. Intenta de nuevo.",
      );
      if (error instanceof ApiError) setEsperaReintento(error.reintentarEn);
    } finally {
      setInscribiendoId(null);
      setPorConfirmar(null);
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Bienestar Universitario"
        title="Eventos para ti"
        description="Conecta, aprende y comparte con tu comunidad."
      />

      {mensaje && <p className="feedback-note" role="status">{mensaje}</p>}
      {errorInscripcion && (
        <p className="error-note" role="alert">
          {errorInscripcion}
          {esperaReintento !== undefined && ` Puedes intentarlo de nuevo en ${esperaReintento} segundos.`}
        </p>
      )}

      {estado.tipo === "cargando" && <EstadoCarga mensaje="Cargando eventos…" />}

      {estado.tipo === "error" && (
        <EstadoError
          mensaje={estado.mensaje}
          onReintentar={() => setIntento((actual) => actual + 1)}
        />
      )}

      {estado.tipo === "exito" && estado.eventos.length === 0 && (
        <EstadoVacio
          titulo="Sin eventos"
          mensaje="No hay eventos disponibles por ahora."
        />
      )}

      {estado.tipo === "exito" && estado.eventos.length > 0 && (
        <div className="event-grid">
          {estado.eventos.map((evento, indice) => {
            const cancelado = evento.estado === "cancelado";
            const sinCupos = evento.cupos_restantes === 0;
            const inscrito = inscritos.has(evento.id);
            const pasado = eventoYaOcurrio(evento.fecha_hora);
            const ocupado = inscribiendoId !== null;
            const porcentajeOcupado = Math.min(
              (evento.cupos_ocupados / evento.cupos) * 100,
              100,
            );

            return (
              <article className="event-card" key={evento.id} aria-labelledby={`evento-${evento.id}`}>
                <div className={`event-art art-${indice}`}>
                  <span>{formatearFechaEvento(evento.fecha_hora)}</span>
                </div>

                <div className="event-body">
                  <h2 id={`evento-${evento.id}`}>{evento.nombre}</h2>
                  <p>{evento.descripcion ?? "Descripción no disponible."}</p>

                  {cancelado && <p className="status">Este evento fue cancelado.</p>}
                  {sinCupos && !cancelado && (
                    <p className="error-text">Este evento ya no tiene cupos disponibles.</p>
                  )}
                  {inscrito && (
                    <p className="status">Ya tienes una inscripción activa en este evento.</p>
                  )}
                  {pasado && !cancelado && (
                    <p className="info-note">Este evento ya ocurrió.</p>
                  )}

                  <div className="capacity">
                    <span aria-hidden="true">
                      <i style={{ width: `${porcentajeOcupado}%` }} />
                    </span>
                    <small>
                      {evento.cupos_ocupados} de {evento.cupos} cupos ocupados ·{" "}
                      {evento.cupos_restantes} disponibles
                    </small>
                  </div>

                  <button
                    className="btn full secondary"
                    type="button"
                    disabled={cancelado || sinCupos || pasado || inscrito || ocupado}
                    aria-busy={inscribiendoId === evento.id}
                    aria-describedby={`evento-${evento.id}`}
                    onClick={() => { setMensaje(""); setErrorInscripcion(""); setPorConfirmar(evento); }}
                  >
                    {inscribiendoId === evento.id
                      ? "Inscribiendo…"
                      : cancelado
                        ? "Inscripción no disponible"
                        : inscrito
                          ? "Ya inscrito"
                        : sinCupos
                          ? "Sin cupos disponibles"
                          : pasado
                            ? "Evento finalizado"
                            : "Inscribirme"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {porConfirmar && (
        <Modal title="Confirmar inscripción" onClose={() => { if (!inscribiendoId) setPorConfirmar(null); }}>
          <p>Vas a inscribirte a este evento:</p>
          <dl className="modal-summary">
            <div><dt>Evento</dt><dd>{porConfirmar.nombre}</dd></div>
            <div><dt>Fecha y hora</dt><dd>{formatearFechaEvento(porConfirmar.fecha_hora)}</dd></div>
            <div><dt>Cupos</dt><dd>Quedan {porConfirmar.cupos_restantes} de {porConfirmar.cupos}</dd></div>
          </dl>
          <div className="form-actions">
            <button className="btn secondary" type="button" disabled={inscribiendoId !== null} onClick={() => setPorConfirmar(null)}>Volver</button>
            <button className="btn primary" type="button" disabled={inscribiendoId !== null} onClick={() => void inscribirse(porConfirmar)}>
              {inscribiendoId ? "Inscribiendo…" : "Confirmar inscripción"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

type CampoEvento = "nombre" | "descripcion" | "fecha" | "hora" | "cupos";

/** El servidor llama `fecha_hora` a lo que aquí son dos campos. */
const CAMPOS_SERVIDOR: Record<string, CampoEvento> = {
  nombre: "nombre", descripcion: "descripcion", fecha_hora: "fecha", cupos: "cupos",
};

function EventsAdmin() {
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState<
    | { tipo: "cargando" }
    | { tipo: "error"; mensaje: string }
    | { tipo: "exito"; eventos: Evento[] }
  >({ tipo: "cargando" });
  const [create, setCreate] = useState(false);
  const [editing, setEditing] = useState<Evento | null>(null);
  const [canceling, setCanceling] = useState<Evento | null>(null);
  const [cancelError, setCancelError] = useState("");
  const [participantsFor, setParticipantsFor] = useState<Evento | null>(null);
  const [participantsAttempt, setParticipantsAttempt] = useState(0);
  const [participantsState, setParticipantsState] = useState<
    | { tipo: "cargando" }
    | { tipo: "error"; mensaje: string }
    | { tipo: "exito"; participantes: ParticipanteEvento[] }
  >({ tipo: "cargando" });
  const [participantsRetry, setParticipantsRetry] = useState<number>();
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [cupos, setCupos] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [errorCrear, setErrorCrear] = useState("");
  const [errorCampo, setErrorCampo] = useState<{ campo: CampoEvento; mensaje: string } | null>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const errorDe = (campo: CampoEvento) => errorCampo?.campo === campo ? errorCampo.mensaje : undefined;

  function senalar(campo: CampoEvento, mensajeCampo: string) {
    setErrorCampo({ campo, mensaje: mensajeCampo });
    const control = formulario.current?.elements.namedItem(campo);
    if (control instanceof HTMLElement) control.focus();
  }

  function limpiarFormulario() {
    setNombre("");
    setDescripcion("");
    setFecha("");
    setHora("");
    setCupos("");
  }

  function cerrarFormulario() {
    setCreate(false);
    // Lo escrito para un evento nuevo se conserva; los datos de una edición no deben pasar al siguiente.
    if (editing) limpiarFormulario();
    setEditing(null);
  }
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    if (!participantsFor) return;
    let vigente = true;
    setParticipantsState({ tipo: "cargando" });
    api.get<ParticipantesRespuesta>(
      `/eventos/${encodeURIComponent(participantsFor.id)}/inscripciones`,
    ).then(({ participantes }) => {
      if (vigente) setParticipantsState({ tipo: "exito", participantes });
    }).catch((error: unknown) => {
      if (!vigente) return;
      if (error instanceof ApiError && (
        error.status === 401 || error.esCambioContrasenaRequerido
      )) return;
      const espera = error instanceof ApiError ? error.reintentarEn : undefined;
      setParticipantsRetry(espera);
      setParticipantsState({
        tipo: "error",
        mensaje: `${error instanceof ApiError ? error.message : "No se pudieron cargar las personas inscritas."}${espera === undefined ? "" : ` Puedes intentarlo de nuevo en ${espera} segundos.`}`,
      });
    });
    return () => { vigente = false; };
  }, [participantsFor, participantsAttempt]);

  useEffect(() => {
    let vigente = true;
    setEstado({ tipo: "cargando" });
    api.get<EventosRespuesta>("/eventos")
      .then(({ eventos }) => {
        if (vigente) setEstado({ tipo: "exito", eventos });
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        if (error instanceof ApiError && (
          error.status === 401 || error.esCambioContrasenaRequerido
        )) return;
        const espera = error instanceof ApiError ? error.reintentarEn : undefined;
        const mensajeError = error instanceof ApiError
          ? error.message
          : "No se pudieron cargar los eventos. Intenta de nuevo.";
        setEstado({
          tipo: "error",
          mensaje: espera === undefined ? mensajeError
            : `${mensajeError} Puedes intentarlo de nuevo en ${espera} segundos.`,
        });
      });
    return () => { vigente = false; };
  }, [intento]);

  async function crearEvento(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorCrear("");
    setErrorCampo(null);
    const nombreLimpio = nombre.trim();
    const cuposNumero = Number(cupos);
    const fechaHora = `${fecha}T${hora}:00-05:00`;
    if (!nombreLimpio) {
      senalar("nombre", "Escribe el nombre del evento.");
      return;
    }
    if (!fecha) {
      senalar("fecha", "Elige la fecha del evento.");
      return;
    }
    if (!hora) {
      senalar("hora", "Elige la hora del evento.");
      return;
    }
    if (new Date(fechaHora).getTime() <= Date.now()) {
      // Si el día es hoy, lo que hay que corregir es la hora.
      senalar(fecha === fechaActualBogota(new Date()) ? "hora" : "fecha", "La fecha del evento debe ser futura.");
      return;
    }
    if (!Number.isInteger(cuposNumero) || cuposNumero <= 0) {
      senalar("cupos", "Los cupos deben ser un número entero mayor que 0.");
      return;
    }

    setGuardando(true);
    try {
      const datos = {
        nombre: nombreLimpio,
        descripcion: descripcion.trim() || null,
        fecha_hora: fechaHora,
        cupos: cuposNumero,
      };
      const { evento } = editing
        ? await api.patch<EventoRespuesta>(`/eventos/${encodeURIComponent(editing.id)}`, datos)
        : await api.post<EventoRespuesta>("/eventos", datos);
      setEstado((actual) => {
        const eventos = actual.tipo === "exito" ? actual.eventos : [];
        return {
          tipo: "exito",
          eventos: editing
            ? eventos.map((item) => item.id === evento.id ? evento : item)
            : [evento, ...eventos],
        };
      });
      setCreate(false);
      setEditing(null);
      limpiarFormulario();
      setMensaje(`Se ${editing ? "actualizó" : "creó"} el evento “${evento.nombre}”.`);
    } catch (error) {
      if (error instanceof ApiError && (
        error.status === 401 || error.esCambioContrasenaRequerido
      )) return;
      const mensajeError = error instanceof ApiError
        ? error.message
        : "No se pudo crear el evento. Intenta de nuevo.";
      const espera = error instanceof ApiError ? error.reintentarEn : undefined;
      if (error instanceof ApiError) {
        const detalle = error.detalles.find(({ campo }) => CAMPOS_SERVIDOR[campo]);
        if (detalle) return senalar(CAMPOS_SERVIDOR[detalle.campo], detalle.mensaje);
        if (error.codigo === "CUPOS_MENORES_QUE_INSCRITOS") return senalar("cupos", mensajeError);
      }
      setErrorCrear(espera === undefined ? mensajeError
        : `${mensajeError} Puedes intentarlo de nuevo en ${espera} segundos.`);
    } finally {
      setGuardando(false);
    }
  }

  async function cancelarEvento() {
    if (!canceling) return;
    setCancelError("");
    setGuardando(true);
    try {
      const { evento } = await api.delete<EventoRespuesta>(
        `/eventos/${encodeURIComponent(canceling.id)}`,
      );
      setEstado((actual) => actual.tipo === "exito" ? {
        ...actual,
        eventos: actual.eventos.map((item) => item.id === evento.id ? evento : item),
      } : actual);
      setMensaje(`Se canceló el evento “${evento.nombre}”. Sus inscripciones se conservaron.`);
      setCanceling(null);
    } catch (error) {
      if (error instanceof ApiError && (
        error.status === 401 || error.esCambioContrasenaRequerido
      )) return;
      const espera = error instanceof ApiError ? error.reintentarEn : undefined;
      setCancelError(`${error instanceof ApiError ? error.message : "No se pudo cancelar el evento."}${espera === undefined ? "" : ` Puedes intentarlo de nuevo en ${espera} segundos.`}`);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Bienestar Universitario"
        title="Gestión de eventos"
        description="Crea, edita y consulta las actividades disponibles."
        action={
          <button className="btn primary" type="button" onClick={() => {
            setErrorCrear("");
            setErrorCampo(null);
            setMensaje("");
            setCreate(true);
          }}>
            <Icon name="plus" /> Crear evento
          </button>
        }
      />

      {mensaje && <p className="feedback-note" role="status">{mensaje}</p>}

      {estado.tipo === "cargando" && <EstadoCarga mensaje="Cargando eventos…" />}
      {estado.tipo === "error" && (
        <EstadoError
          mensaje={estado.mensaje}
          onReintentar={() => setIntento((actual) => actual + 1)}
        />
      )}
      {estado.tipo === "exito" && estado.eventos.length === 0 && (
        <EstadoVacio titulo="Sin eventos" mensaje="No hay eventos disponibles por ahora." />
      )}
      {estado.tipo === "exito" && estado.eventos.length > 0 && (
        <div className="event-grid">
          {estado.eventos.map((evento, indice) => (
            <article className="event-card" key={evento.id} aria-labelledby={`evento-${evento.id}`}>
              <div className={`event-art art-${indice}`}>
                <span>{formatearFechaEvento(evento.fecha_hora)}</span>
              </div>
              <div className="event-body">
                <h2 id={`evento-${evento.id}`}>{evento.nombre}</h2>
                <p>{evento.descripcion ?? "Descripción no disponible."}</p>
                <div className="admin-event-meta">
                  <span>{evento.cupos_ocupados} de {evento.cupos} cupos ocupados · {evento.cupos_restantes} disponibles</span>
                  <span className={`status ${evento.estado === "activo" ? "active" : ""}`}>
                    {evento.estado === "activo" ? "Activo" : "Cancelado"}
                  </span>
                </div>
                <div className="admin-event-actions">
                  {evento.estado === "activo" && (
                    <>
                      <button className="btn secondary" type="button" aria-describedby={`evento-${evento.id}`} onClick={() => {
                        const local = fechaYHoraBogota(evento.fecha_hora);
                        setEditing(evento);
                        setNombre(evento.nombre);
                        setDescripcion(evento.descripcion ?? "");
                        setFecha(local.fecha);
                        setHora(local.hora);
                        setCupos(String(evento.cupos));
                        setErrorCrear("");
                        setErrorCampo(null);
                        setCreate(true);
                      }}>Editar</button>
                      <button className="btn text-danger" type="button" aria-describedby={`evento-${evento.id}`} onClick={() => {
                        setCancelError("");
                        setCanceling(evento);
                      }}>Cancelar evento</button>
                    </>
                  )}
                  <button className="btn secondary" type="button" aria-describedby={`evento-${evento.id}`} onClick={() => {
                    setParticipantsRetry(undefined);
                    setParticipantsFor(evento);
                  }}>Ver inscritos</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {create && (
        <Modal title={editing ? "Editar evento" : "Crear evento"} onClose={() => {
          if (!guardando) cerrarFormulario();
        }}>
          <form ref={formulario} className="form-grid" noValidate onSubmit={(event) => void crearEvento(event)}>
            <p className="nota-obligatorios">Todos los campos son obligatorios, excepto la descripción.</p>
            <Field label="Nombre del evento" error={errorDe("nombre")}>
              <input name="nombre" required value={nombre} onChange={(event) => setNombre(event.target.value)} />
            </Field>
            <Field label="Descripción" error={errorDe("descripcion")}>
              <textarea name="descripcion" value={descripcion} onChange={(event) => setDescripcion(event.target.value)} />
            </Field>
            <div className="two-col">
              <Field label="Fecha" error={errorDe("fecha")}>
                <input name="fecha" required min={fechaActualBogota(new Date())} type="date" value={fecha} onChange={(event) => setFecha(event.target.value)} />
              </Field>
              <Field label="Hora" error={errorDe("hora")}>
                <input name="hora" required type="time" value={hora} onChange={(event) => setHora(event.target.value)} />
              </Field>
            </div>
            <Field label="Cupos disponibles" error={errorDe("cupos")}>
              <input name="cupos" required min={Math.max(1, editing?.cupos_ocupados ?? 1)} step={1} type="number" value={cupos} onChange={(event) => setCupos(event.target.value)} />
            </Field>
            {errorCrear && <p className="error-note" role="alert">{errorCrear}</p>}
            <div className="form-actions">
              <button className="btn secondary" type="button" disabled={guardando} onClick={cerrarFormulario}>Cancelar</button>
              <button className="btn primary" type="submit" disabled={guardando}>
                {guardando ? "Guardando…" : editing ? "Guardar cambios" : "Crear evento"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {canceling && (
        <Modal title="Cancelar evento" onClose={() => {
          if (!guardando) setCanceling(null);
        }}>
          <p>El evento <strong>{canceling.nombre}</strong> pasará a estado cancelado. El registro y las inscripciones existentes se conservarán.</p>
          {cancelError && <p className="error-note" role="alert">{cancelError}</p>}
          <div className="form-actions">
            <button className="btn secondary" type="button" disabled={guardando} onClick={() => setCanceling(null)}>Volver</button>
            <button className="btn primary" type="button" disabled={guardando} onClick={() => void cancelarEvento()}>
              {guardando ? "Cancelando…" : "Confirmar cancelación"}
            </button>
          </div>
        </Modal>
      )}
      {participantsFor && (
        <Modal title="Personas inscritas" onClose={() => setParticipantsFor(null)}>
          <p className="participant-event-name">{participantsFor.nombre}</p>
          {participantsState.tipo === "cargando" && <EstadoCarga mensaje="Cargando personas inscritas…" />}
          {participantsState.tipo === "error" && (
            <div className="error-state" role="alert">
              <p>{participantsState.mensaje}</p>
              {participantsRetry !== undefined && participantsRetry > 0 && (
                <p role="status" aria-live="off">Podrás reintentar en {participantsRetry} s.</p>
              )}
              <button className="btn secondary" type="button" onClick={() => setParticipantsAttempt((actual) => actual + 1)}>Reintentar</button>
            </div>
          )}
          {participantsState.tipo === "exito" && participantsState.participantes.length === 0 && (
            <EstadoVacio compacto mensaje="Este evento todavía no tiene personas inscritas." />
          )}
          {participantsState.tipo === "exito" && participantsState.participantes.length > 0 && (
            <ul className="participant-list">
              {participantsState.participantes.map((persona) => (
                <li key={persona.id}>
                  <strong>{persona.nombre_completo}</strong>
                  <span className={`status ${persona.estado === "activa" ? "active" : ""}`}>
                    {persona.estado === "activa" ? "Activa" : "Cancelada"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}

export default Events;