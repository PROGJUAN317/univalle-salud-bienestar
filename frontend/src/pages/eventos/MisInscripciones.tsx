import { useEffect, useState } from "react";
import { useUsuario } from "@/auth/AuthContext";
import {
  EstadoCarga,
  EstadoError,
  EstadoVacio,
  Icon,
  Modal,
  PageTitle,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import type {
  Evento,
  EventosRespuesta,
  Inscripcion,
  InscripcionRespuesta,
  InscripcionesRespuesta,
} from "@/lib/types";

type InscripcionConCupos = Inscripcion & {
  datosEvento?: Evento;
};

type EstadoLista =
  | { tipo: "cargando" }
  | { tipo: "error"; mensaje: string }
  | { tipo: "exito"; inscripciones: InscripcionConCupos[] };

function formatearFecha(fechaHora: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(new Date(fechaHora));
}

function MisInscripciones({ onVolverEventos }: { onVolverEventos: () => void }) {
  const usuario = useUsuario();
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState<EstadoLista>({ tipo: "cargando" });
  const [porCancelar, setPorCancelar] = useState<InscripcionConCupos | null>(null);
  const [cancelandoId, setCancelandoId] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [errorCancelacion, setErrorCancelacion] = useState("");
  const [reintentarEn, setReintentarEn] = useState<number>();

  const filtroUsuario = usuario.rol === "administrador"
    ? `?usuario_id=${encodeURIComponent(String(usuario.id))}`
    : "";

  useEffect(() => {
    let vigente = true;
    Promise.all([
      api.get<InscripcionesRespuesta>(`/inscripciones${filtroUsuario}`),
      api.get<EventosRespuesta>("/eventos"),
    ])
      .then(([{ inscripciones }, { eventos }]) => {
        if (!vigente) return;

        const eventosPorId = new Map(eventos.map((evento) => [evento.id, evento]));
        setEstado({
          tipo: "exito",
          inscripciones: inscripciones.map((inscripcion) => ({
            ...inscripcion,
            datosEvento: eventosPorId.get(inscripcion.evento.id),
          })),
        });
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        const mensajeError = error instanceof ApiError
          ? error.message
          : "No se pudieron cargar tus inscripciones. Intenta de nuevo.";
        setEstado({ tipo: "error", mensaje: mensajeError });
      });

    return () => {
      vigente = false;
    };
  }, [filtroUsuario, intento]);

  async function cancelar(inscripcion: InscripcionConCupos) {
    if (cancelandoId) return;

    setCancelandoId(inscripcion.id);
    setErrorCancelacion("");
    setMensaje("");
    setReintentarEn(undefined);

    try {
      const { inscripcion: cancelada } = await api.delete<InscripcionRespuesta>(
        `/inscripciones/${encodeURIComponent(inscripcion.id)}`,
      );
      setEstado((actual) => actual.tipo === "exito"
        ? {
          ...actual,
          inscripciones: actual.inscripciones.map((item) => item.id === cancelada.id
            ? {
              ...item,
              estado: cancelada.estado,
              datosEvento: item.datosEvento && {
                ...item.datosEvento,
                cupos_ocupados: Math.max(item.datosEvento.cupos_ocupados - 1, 0),
                cupos_restantes: Math.min(item.datosEvento.cupos_restantes + 1, item.datosEvento.cupos),
              },
            }
            : item),
        }
        : actual);
      setMensaje(`Cancelaste tu inscripción a “${inscripcion.evento.nombre}”.`);
      setIntento((actual) => actual + 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return;
      setErrorCancelacion(error instanceof ApiError
        ? error.message
        : "No se pudo cancelar la inscripción. Intenta de nuevo.");
      if (error instanceof ApiError && error.status === 429) {
        setReintentarEn(error.reintentarEn);
      }
    } finally {
      setCancelandoId(null);
      setPorCancelar(null);
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Bienestar Universitario"
        title="Mis inscripciones"
        description="Consulta el estado de tus inscripciones a eventos."
        action={<button className="btn secondary" type="button" onClick={onVolverEventos}>Volver a Eventos</button>}
      />

      {mensaje && <p className="feedback-note" role="status">{mensaje}</p>}
      {errorCancelacion && (
        <p className="error-note" role="alert">
          {errorCancelacion}
          {reintentarEn !== undefined && ` Puedes intentarlo de nuevo en ${reintentarEn} segundos.`}
        </p>
      )}

      {estado.tipo === "cargando" && (
        <EstadoCarga mensaje="Cargando tus inscripciones…" />
      )}

      {estado.tipo === "error" && (
        <EstadoError
          mensaje={estado.mensaje}
          onReintentar={() => {
            setEstado({ tipo: "cargando" });
            setIntento((actual) => actual + 1);
          }}
        />
      )}

      {estado.tipo === "exito" && estado.inscripciones.length === 0 && (
        <EstadoVacio
          titulo="Aún no tienes inscripciones"
          mensaje="Cuando te inscribas a un evento, aparecerá aquí."
          accion={<button className="btn primary" type="button" onClick={onVolverEventos}>Ver eventos</button>}
        >
          <Icon name="spark" size={28} />
        </EstadoVacio>
      )}

      {estado.tipo === "exito" && estado.inscripciones.length > 0 && (
        <div className="list-stack">
          {estado.inscripciones.map((inscripcion) => {
            const eventoCancelado = inscripcion.evento.estado === "cancelado";
            const puedeCancelar =
              inscripcion.estado === "activa" && !eventoCancelado;

            return (
              <article className="surface" key={inscripcion.id} aria-labelledby={`inscripcion-${inscripcion.id}`}>
                <div className="section-head compact">
                  <div>
                    <h2 id={`inscripcion-${inscripcion.id}`}>{inscripcion.evento.nombre}</h2>
                    <p>{formatearFecha(inscripcion.evento.fecha_hora)}</p>
                  </div>
                  <span className={`status ${inscripcion.estado === "activa" ? "active" : ""}`}>
                    {inscripcion.estado === "activa" ? "Activa" : "Cancelada"}
                  </span>
                </div>

                {eventoCancelado && (
                  <p className="info-note">
                    El evento fue cancelado; se conserva el registro de tu inscripción.
                  </p>
                )}

                <p>
                  {inscripcion.datosEvento
                    ? `${inscripcion.datosEvento.cupos_ocupados} de ${inscripcion.datosEvento.cupos} cupos ocupados · ${inscripcion.datosEvento.cupos_restantes} disponibles`
                    : "La información de cupos no está disponible."}
                </p>

                {puedeCancelar && (
                  <div className="form-actions">
                    <button
                      className="btn text-danger"
                      type="button"
                      disabled={cancelandoId !== null}
                      aria-describedby={`inscripcion-${inscripcion.id}`}
                      onClick={() => setPorCancelar(inscripcion)}
                    >
                      {cancelandoId === inscripcion.id
                        ? "Cancelando…"
                        : "Cancelar inscripción"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {porCancelar && (
        <Modal title="Cancelar inscripción" onClose={() => { if (!cancelandoId) setPorCancelar(null); }}>
          <p>Vas a liberar tu cupo. Si cambias de idea, podrás inscribirte de nuevo solo si quedan cupos.</p>
          <dl className="modal-summary">
            <div><dt>Evento</dt><dd>{porCancelar.evento.nombre}</dd></div>
            <div><dt>Fecha y hora</dt><dd>{formatearFecha(porCancelar.evento.fecha_hora)}</dd></div>
          </dl>
          <div className="form-actions">
            <button className="btn secondary" type="button" disabled={cancelandoId !== null} onClick={() => setPorCancelar(null)}>
              Conservar inscripción
            </button>
            <button className="btn primary" type="button" disabled={cancelandoId !== null} onClick={() => void cancelar(porCancelar)}>
              {cancelandoId ? "Cancelando…" : "Sí, cancelar"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export default MisInscripciones;