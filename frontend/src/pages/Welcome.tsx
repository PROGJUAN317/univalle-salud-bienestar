import { useState } from "react";
import { EstadoCarga, EstadoError, EstadoVacio, Icon } from "@/components/ui";
import { useUsuario } from "@/auth/AuthContext";
import { nombreCorto } from "@/lib/nombres";
import type { CitaDetalle, ListarCitasRespuesta, Page, ProfesionalesRespuesta } from "@/lib/types";
import { useConsulta } from "@/lib/useConsulta";
import { fechaActualBogota } from "@/lib/validadores";

const ESPECIALIDADES: Record<string, string> = { psicologia: "Psicología", odontologia: "Odontología" };

const formatear = (instante: string | Date, opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-CO", { ...opciones, timeZone: "America/Bogota" }).format(new Date(instante));

function textoDeHoy(cantidad: number | undefined) {
  if (cantidad === undefined) return "Esta es tu agenda de bienestar.";
  if (cantidad === 0) return "No tienes citas programadas para hoy.";
  return `Tienes ${cantidad} ${cantidad === 1 ? "cita programada" : "citas programadas"} para hoy.`;
}

function Welcome({ setPage }: { setPage: (p: Page) => void }) {
  const usuario = useUsuario();
  const isPro = usuario.rol === "profesional";
  const [ahora] = useState(() => new Date());
  const hoy = fechaActualBogota(ahora);
  const fechaLarga = formatear(ahora, { weekday: "long", day: "numeric", month: "long" });

  // Medianoche en Bogotá (UTC-5): trae las citas de hoy y las siguientes, ordenadas por fecha.
  const citas = useConsulta<ListarCitasRespuesta>(
    `/citas?desde=${encodeURIComponent(`${hoy}T05:00:00.000Z`)}&limite=100`,
    "No se pudo cargar tu próxima cita. Intenta de nuevo.",
  );
  const catalogo = useConsulta<ProfesionalesRespuesta>("/profesionales", "");

  const activas = citas.datos?.datos.filter(({ estado }) => estado === "activa");
  const proxima = activas?.find(({ fin }) => Date.parse(fin) > ahora.getTime());
  const esPropia = (cita: CitaDetalle) => String(cita.paciente_id) === String(usuario.id);
  const paraHoy = activas?.filter((cita) => !esPropia(cita) && fechaActualBogota(new Date(cita.inicio)) === hoy).length;

  return (
    <>
      <div className="welcome">
        <div>
          <p className="eyebrow">{fechaLarga.charAt(0).toUpperCase() + fechaLarga.slice(1)}</p>
          <h1>Hola, {nombreCorto(usuario.nombre_completo)}</h1>
          <p>{isPro ? textoDeHoy(paraHoy) : "¿Cómo podemos acompañarte hoy?"}</p>
        </div>
        <img src="/assets/bc385.svg" alt="" />
      </div>
      <div className="section-head"><div><h2>{isPro ? "Tu jornada" : "Accesos rápidos"}</h2><p>{isPro ? "Consulta y administra tu agenda." : "Todo lo que necesitas en un solo lugar."}</p></div></div>
      <div className="quick-grid">
        <button className="quick-card red" onClick={() => setPage(isPro ? "cronograma" : "agendar")}><span className="quick-icon"><Icon name="calendar" size={24} /></span><span><strong>{isPro ? "Ver cronograma" : "Agendar una cita"}</strong><small>{isPro ? "Tu agenda de la semana" : "Psicología u odontología"}</small></span><Icon name="arrow" /></button>
        <button className="quick-card" onClick={() => setPage("eventos")}><span className="quick-icon"><Icon name="spark" size={24} /></span><span><strong>Explorar eventos</strong><small>Actividades de Bienestar</small></span><Icon name="arrow" /></button>
        <button className="quick-card" onClick={() => setPage("citas")}><span className="quick-icon"><Icon name="clock" size={24} /></span><span><strong>Mis citas</strong><small>Consulta tus próximas visitas</small></span><Icon name="arrow" /></button>
      </div>
      <div className="section-head"><div><h2>Próximamente</h2><p>Tu próxima cita.</p></div></div>
      {!citas.datos && !citas.error && <EstadoCarga mensaje="Cargando tu próxima cita…" />}
      {citas.error && <EstadoError mensaje={citas.error} onReintentar={citas.reintentar} />}
      {citas.datos && !proxima && (
        <EstadoVacio
          nivel={3}
          titulo="No tienes citas próximas"
          mensaje={isPro ? "Cuando alguien agende contigo, la verás aquí." : "Agenda una cita de psicología u odontología cuando la necesites."}
          accion={!isPro && <button type="button" className="btn primary" onClick={() => setPage("agendar")}>Agendar cita</button>}
        />
      )}
      {proxima && <ProximaCita cita={proxima} conPaciente={isPro && !esPropia(proxima)} catalogo={catalogo.datos} onVer={() => setPage("citas")} />}
    </>
  );
}

function ProximaCita({ cita, conPaciente, catalogo, onVer }: {
  cita: CitaDetalle;
  conPaciente: boolean;
  catalogo?: ProfesionalesRespuesta;
  onVer: () => void;
}) {
  const profesional = catalogo?.profesionales.find(({ id }) => String(id) === String(cita.profesional_id));
  const persona = conPaciente ? cita.paciente_nombre : profesional?.nombre_completo;
  return (
    <article className="appointment-feature" aria-labelledby="proxima-cita">
      <div className="date-block" aria-hidden="true">
        <strong>{formatear(cita.inicio, { day: "2-digit" })}</strong>
        <span>{formatear(cita.inicio, { month: "short" }).replace(".", "").toUpperCase()}</span>
      </div>
      <div className="appointment-info">
        {profesional && <span className="tag">{ESPECIALIDADES[profesional.especialidad] ?? profesional.especialidad}</span>}
        <h3 id="proxima-cita">{persona ? `Cita con ${persona}` : "Tu próxima cita"}</h3>
        <p><Icon name="clock" /> {formatear(cita.inicio, { weekday: "long", day: "numeric", month: "long" })}, {formatear(cita.inicio, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</p>
      </div>
      <button type="button" className="btn secondary" onClick={onVer}>Ver mis citas</button>
    </article>
  );
}

export default Welcome;
