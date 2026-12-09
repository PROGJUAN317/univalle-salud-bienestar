import { useState } from "react";
import AvisoVistaPrevia from "@/components/AvisoVistaPrevia";
import { Icon, Field, PageTitle, Modal } from "@/components/ui";

function Professionals() {
  const [create, setCreate] = useState(false);
  const [saved, setSaved] = useState(false);
  return <>
    <AvisoVistaPrevia />
    <PageTitle eyebrow="Equipo de atención" title="Profesionales" description="Administra el equipo de psicología y odontología." action={<button className="btn primary" onClick={() => setCreate(true)}><Icon name="plus" /> Crear profesional</button>} />
    <div className="surface table-wrap"><div className="table-search"><div className="search-box"><Icon name="search" /><input aria-label="Buscar profesional" placeholder="Buscar por nombre" /></div></div><table><thead><tr><th>Profesional</th><th>Especialidad</th><th>Estado</th><th>Próxima cita</th></tr></thead><tbody>{[["Laura Mendoza", "Psicología", "Hoy, 10:00"], ["Andrés Cabrera", "Psicología", "Hoy, 14:00"], ["Valentina Ruiz", "Odontología", "Mañana, 11:00"]].map((p) => <tr key={p[0]}><td><div className="table-person"><span className="avatar pale">{p[0].split(" ").map(x => x[0]).join("")}</span><strong>{p[0]}</strong></div></td><td>{p[1]}</td><td><span className="status active">Activo</span></td><td>{p[2]}</td></tr>)}</tbody></table></div>
    {create && <Modal title={saved ? "Profesional creado" : "Crear profesional"} onClose={() => { setCreate(false); setSaved(false); }}>{saved ? <div className="password-once"><span className="success-mark"><Icon name="check" size={30} /></span><button className="btn primary full" onClick={() => { setCreate(false); setSaved(false); }}>Entendido</button></div> : <><div className="two-col"><Field label="Nombre completo"><input placeholder="Nombres y apellidos" /></Field><Field label="Especialidad"><select><option>Psicología</option><option>Odontología</option></select></Field><Field label="Tipo de documento"><select><option>CC</option><option>CE</option><option>PA</option></select></Field><Field label="Número de documento"><input placeholder="Número de identificación" /></Field><Field label="Correo institucional"><input type="email" placeholder="nombre@correounivalle.edu.co" /></Field><Field label="Fecha de nacimiento"><input type="date" /></Field></div><div className="form-actions"><button className="btn secondary" onClick={() => setCreate(false)}>Cancelar</button><button className="btn primary" onClick={() => setSaved(true)}>Guardar profesional</button></div></>}</Modal>}
  </>;
}

export default Professionals;
