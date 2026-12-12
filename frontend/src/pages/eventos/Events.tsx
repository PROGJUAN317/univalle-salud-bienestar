import { useEffect, useState } from "react";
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
import type {
  Evento,
  EventoRespuesta,
  EventosRespuesta,
  InscripcionRespuesta,
} from "@/lib/types";

function Events({ admin = false }: { admin?: boolean }) {
  return admin ? <EventsAdmin /> : <EventsComunidad />;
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

function EventsComunidad() {
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState<
    | { tipo: "cargando" }
    | { tipo: "error"; mensaje: string }
    | { tipo: "exito"; eventos: Evento[] }
  >({ tipo: "cargando" });
  const [inscritos, setInscritos] = useState<Set<string>>(() => new Set());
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
              <article className="event-card" key={evento.id}>
                <div className={`event-art art-${indice}`}>
                  <span>{formatearFechaEvento(evento.fecha_hora)}</span>
                </div>

                <div className="event-body">
                  <h2>{evento.nombre}</h2>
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
                    onClick={() => void inscribirse(evento)}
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
    </>
  );
}

function EventsAdmin() {
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState<
    | { tipo: "cargando" }
    | { tipo: "error"; mensaje: string }
    | { tipo: "exito"; eventos: Evento[] }
  >({ tipo: "cargando" });
  const [create, setCreate] = useState(false);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [cupos, setCupos] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [errorCrear, setErrorCrear] = useState("");
  const [mensaje, setMensaje] = useState("");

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
    const nombreLimpio = nombre.trim();
    const cuposNumero = Number(cupos);
    const fechaHora = `${fecha}T${hora}:00-05:00`;
    if (!nombreLimpio) {
      setErrorCrear("Escribe el nombre del evento.");
      return;
    }
    if (!fecha || !hora || new Date(fechaHora).getTime() <= Date.now()) {
      setErrorCrear("La fecha del evento debe ser futura.");
      return;
    }
    if (!Number.isInteger(cuposNumero) || cuposNumero <= 0) {
      setErrorCrear("Los cupos deben ser un número entero mayor que 0.");
      return;
    }

    setGuardando(true);
    try {
      const { evento } = await api.post<EventoRespuesta>("/eventos", {
        nombre: nombreLimpio,
        ...(descripcion.trim() ? { descripcion: descripcion.trim() } : {}),
        fecha_hora: fechaHora,
        cupos: cuposNumero,
      });
      setEstado((actual) => ({
        tipo: "exito",
        eventos: actual.tipo === "exito" ? [evento, ...actual.eventos] : [evento],
      }));
      setCreate(false);
      setNombre("");
      setDescripcion("");
      setFecha("");
      setHora("");
      setCupos("");
      setMensaje(`Se creó el evento “${evento.nombre}”.`);
    } catch (error) {
      if (error instanceof ApiError && (
        error.status === 401 || error.esCambioContrasenaRequerido
      )) return;
      const mensajeError = error instanceof ApiError
        ? error.message
        : "No se pudo crear el evento. Intenta de nuevo.";
      const espera = error instanceof ApiError ? error.reintentarEn : undefined;
      setErrorCrear(espera === undefined ? mensajeError
        : `${mensajeError} Puedes intentarlo de nuevo en ${espera} segundos.`);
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
            <article className="event-card" key={evento.id}>
              <div className={`event-art art-${indice}`}>
                <span>{formatearFechaEvento(evento.fecha_hora)}</span>
              </div>
              <div className="event-body">
                <h2>{evento.nombre}</h2>
                <p>{evento.descripcion ?? "Descripción no disponible."}</p>
                <div className="admin-event-meta">
                  <span>{evento.cupos_ocupados} de {evento.cupos} cupos ocupados · {evento.cupos_restantes} disponibles</span>
                  <span className={`status ${evento.estado === "activo" ? "active" : ""}`}>
                    {evento.estado === "activo" ? "Activo" : "Cancelado"}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {create && (
        <Modal title="Crear evento" onClose={() => {
          if (!guardando) setCreate(false);
        }}>
          <form className="form-grid" onSubmit={(event) => void crearEvento(event)}>
            <Field label="Nombre del evento">
              <input value={nombre} onChange={(event) => setNombre(event.target.value)} />
            </Field>
            <Field label="Descripción">
              <textarea value={descripcion} onChange={(event) => setDescripcion(event.target.value)} />
            </Field>
            <div className="two-col">
              <Field label="Fecha">
                <input type="date" value={fecha} onChange={(event) => setFecha(event.target.value)} />
              </Field>
              <Field label="Hora">
                <input type="time" value={hora} onChange={(event) => setHora(event.target.value)} />
              </Field>
            </div>
            <Field label="Cupos disponibles">
              <input type="number" value={cupos} onChange={(event) => setCupos(event.target.value)} />
            </Field>
            {errorCrear && <p className="error-note" role="alert">{errorCrear}</p>}
            <div className="form-actions">
              <button className="btn secondary" type="button" disabled={guardando} onClick={() => setCreate(false)}>Cancelar</button>
              <button className="btn primary" type="submit" disabled={guardando}>
                {guardando ? "Creando…" : "Crear evento"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export default Events;