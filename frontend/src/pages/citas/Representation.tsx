import { useState } from "react";
import AvisoVistaPrevia from "@/components/AvisoVistaPrevia";
import { Icon, Field, PageTitle } from "@/components/ui";

function Representation({ onContinue }: { onContinue: () => void }) {
  const [found, setFound] = useState(false);
  return <>
    <AvisoVistaPrevia />
    <PageTitle eyebrow="Gestión administrativa" title="Agendar en representación" description="Busca a la persona y realiza el proceso en su nombre." />
    {found && <div className="acting-note"><Icon name="users" /><span>Estás actuando en nombre de <strong>Daniela Gómez</strong>.</span></div>}
    <section className="surface search-person"><h2>Buscar paciente</h2><p>Ingresa el número de documento registrado.</p><div className="search-line"><Field label="Número de documento"><input placeholder="Ej. 1110456789" /></Field><button className="btn primary" onClick={() => setFound(true)}><Icon name="search" /> Buscar</button></div>{found && <div className="search-result"><div className="avatar pale">DG</div><div><strong>Daniela Gómez</strong><span>CC · 1110456789</span></div><Icon name="check" /></div>}</section>
    {found && <section className="surface next-action"><h2>¿Qué deseas hacer?</h2><div className="choice-grid"><button className="choice selected" onClick={onContinue}><span className="quick-icon"><Icon name="calendar" /></span><span><strong>Agendar una cita</strong><small>Psicología u odontología</small></span><Icon name="arrow" /></button><button className="choice"><span className="quick-icon"><Icon name="spark" /></span><span><strong>Inscribir a un evento</strong><small>Actividades con cupos</small></span><Icon name="arrow" /></button></div></section>}
  </>;
}

export default Representation;
