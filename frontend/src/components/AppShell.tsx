import { ReactNode, useRef, useState } from "react";
import AyudaContacto from "@/components/AyudaContacto";
import { Icon, Logo } from "@/components/ui";
import type { Page } from "@/lib/types";
import { roleNames, nav } from "@/lib/nav";

import AvisoSesion from "@/components/AvisoSesion";
import BotonLecturaVoz from "@/components/BotonLecturaVoz";
import WellbeingAssistant from "@/components/WellbeingAssistant";
import { useAuth, useUsuario } from "@/auth/AuthContext";
import { iniciales, nombreCorto } from "@/lib/nombres";

function AppShell({ page, setPage, children }: { page: Page; setPage: (p: Page) => void; children: ReactNode }) {
  const { cerrarSesion } = useAuth();
  const usuario = useUsuario();
  const role = usuario.rol;
  const [assistantOpen, setAssistantOpen] = useState(false);
  const botonAsistente = useRef<HTMLButtonElement>(null);
  const cerrarAsistente = () => { setAssistantOpen(false); botonAsistente.current?.focus(); };
  const elementosNav = usuario.debe_cambiar_contrasena
    ? nav[role].filter((item) => item.id === "perfil")
    : nav[role];
  return (
    <div className={`app-shell ${elementosNav.length > 6 ? "menu-largo" : ""}`}>
      <a className="skip-link" href="#contenido">Saltar al contenido principal</a>
      <header className="topbar">
        <div className="topbar-brand">
          <Logo />
          <span>{roleNames[role]}</span>
        </div>
        <nav className="top-nav" aria-label={`Menú de ${roleNames[role]}`}>
          {elementosNav.map((item) => <button key={item.id} className={page === item.id ? "active" : ""} aria-current={page === item.id ? "page" : undefined} onClick={() => setPage(item.id)}><Icon name={item.icon} /><span>{item.label}</span></button>)}
        </nav>
        <div className="top-account">
          <div className="avatar" aria-hidden="true">{iniciales(usuario.nombre_completo)}</div><div><strong>{nombreCorto(usuario.nombre_completo)}</strong><small>{roleNames[role]}</small></div>
          <BotonLecturaVoz compacto />
          <button className="icon-button" aria-label="Cerrar sesión" onClick={cerrarSesion}><Icon name="logout" /></button>
        </div>
      </header>
      <main className="content" id="contenido" tabIndex={-1}>{children}</main>
      <AyudaContacto />
      <nav className="bottom-nav" aria-label={`Menú móvil de ${roleNames[role]}`}>
        {elementosNav.map((item) => <button key={item.id} className={page === item.id ? "active" : ""} aria-current={page === item.id ? "page" : undefined} onClick={() => setPage(item.id)}><Icon name={item.icon} /><span>{item.label}</span></button>)}
      </nav>
      <button ref={botonAsistente} type="button" className={`assistant-trigger ${assistantOpen ? "open" : ""}`} aria-label={assistantOpen ? "Cerrar asistente" : "Pregúntale a Nexo"} aria-expanded={assistantOpen} onClick={() => setAssistantOpen(!assistantOpen)}>
        {assistantOpen ? <Icon name="close" size={22} /> : <><Icon name="chat" size={23} /><span>Pregúntale a Nexo</span></>}
      </button>
      {assistantOpen && <WellbeingAssistant setPage={setPage} onClose={() => setAssistantOpen(false)} onEscape={cerrarAsistente} />}
      <AvisoSesion />
    </div>
  );
}

export default AppShell;
