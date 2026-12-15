import AvisoVistaPrevia from "@/components/AvisoVistaPrevia";
import { Icon } from "@/components/ui";
import { useUsuario } from "@/auth/AuthContext";
import { nombreCorto } from "@/lib/nombres";
import type { Page } from "@/lib/types";

function Welcome({ setPage }: { setPage: (p: Page) => void }) {
  const usuario = useUsuario();
  const isPro = usuario.rol === "profesional";
  const hoy = new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
  return (
    <>
      <AvisoVistaPrevia />
      <div className="welcome">
        <div><p className="eyebrow">{hoy.charAt(0).toUpperCase() + hoy.slice(1)}</p><h1>Hola, {nombreCorto(usuario.nombre_completo)}</h1><p>{isPro ? "Tienes 4 citas programadas para hoy." : "¿Cómo podemos acompañarte hoy?"}</p></div>
        <img src="/assets/bc385.svg" alt="" />
      </div>
      <div className="section-head"><div><h2>{isPro ? "Tu jornada" : "Accesos rápidos"}</h2><p>{isPro ? "Consulta y administra tu agenda." : "Todo lo que necesitas en un solo lugar."}</p></div></div>
      <div className="quick-grid">
        <button className="quick-card red" onClick={() => setPage(isPro ? "cronograma" : "agendar")}><span className="quick-icon"><Icon name="calendar" size={24} /></span><span><strong>{isPro ? "Ver cronograma" : "Agendar una cita"}</strong><small>{isPro ? "4 citas para hoy" : "Psicología u odontología"}</small></span><Icon name="arrow" /></button>
        <button className="quick-card" onClick={() => setPage("eventos")}><span className="quick-icon"><Icon name="spark" size={24} /></span><span><strong>Explorar eventos</strong><small>Actividades de Bienestar</small></span><Icon name="arrow" /></button>
        <button className="quick-card" onClick={() => setPage("citas")}><span className="quick-icon"><Icon name="clock" size={24} /></span><span><strong>Mis citas</strong><small>Consulta tus próximas visitas</small></span><Icon name="arrow" /></button>
      </div>
      <div className="section-head"><div><h2>Próximamente</h2><p>Tu agenda de bienestar.</p></div></div>
      <article className="appointment-feature">
        <div className="date-block" aria-hidden="true"><strong>16</strong><span>MAY</span></div>
        <div className="appointment-info"><span className="tag">Odontología</span><h3>Consulta con Dra. Valentina Ruiz</h3><p><Icon name="clock" /> 11:00 · Atención de 1 hora</p></div>
        <button className="btn secondary" onClick={() => setPage("citas")}>Ver detalle</button>
      </article>
    </>
  );
}

export default Welcome;
