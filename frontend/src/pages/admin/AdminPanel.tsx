import AvisoVistaPrevia from "@/components/AvisoVistaPrevia";
import { Icon, PageTitle } from "@/components/ui";
import type { Page } from "@/lib/types";

function AdminPanel({ setPage }: { setPage: (p: Page) => void }) {
  const stats = [["Usuarios activos", "248", "users"], ["Citas activas", "36", "calendar"], ["Eventos publicados", "8", "spark"], ["Cupos ocupados", "67%", "grid"]];
  return <>
    <AvisoVistaPrevia />
    <PageTitle eyebrow="Vista general" title="Panel administrativo" description="Resumen del servicio en la sede Tuluá." />
    <div className="stat-grid">{stats.map((s) => <article className="stat-card" key={s[0]}><span><Icon name={s[2]} /></span><small>{s[0]}</small><strong>{s[1]}</strong></article>)}</div>
    <div className="admin-grid"><section className="surface"><div className="section-head compact"><div><h2>Citas por especialidad</h2><p>Estado actual</p></div></div><div className="bar-row"><span>Psicología</span><div><i style={{ width: "68%" }} /></div><strong>24</strong></div><div className="bar-row"><span>Odontología</span><div><i style={{ width: "34%" }} /></div><strong>12</strong></div></section><section className="surface"><div className="section-head compact"><div><h2>Acciones rápidas</h2><p>Gestión frecuente</p></div></div><button className="admin-link" onClick={() => setPage("profesionales")}><Icon name="user" />Crear profesional<Icon name="arrow" /></button><button className="admin-link" onClick={() => setPage("representacion")}><Icon name="users" />Agendar en representación<Icon name="arrow" /></button><button className="admin-link" onClick={() => setPage("admin-eventos")}><Icon name="spark" />Crear evento<Icon name="arrow" /></button></section></div>
  </>;
}

export default AdminPanel;
