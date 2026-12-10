import { ReactNode, useState } from "react";
import { Icon, Logo } from "@/components/ui";
import type { Page } from "@/lib/types";
import { roleNames, nav } from "@/lib/nav";

import WellbeingAssistant from "@/components/WellbeingAssistant";
import { useAuth, useUsuario } from "@/auth/AuthContext";
import { iniciales, nombreCorto } from "@/lib/nombres";

function AppShell({ page, setPage, children }: { page: Page; setPage: (p: Page) => void; children: ReactNode }) {
  const { cerrarSesion } = useAuth();
  const usuario = useUsuario();
  const role = usuario.rol;
  const [assistantOpen, setAssistantOpen] = useState(false);
  const elementosNav = usuario.debe_cambiar_contrasena
    ? nav[role].filter((item) => item.id === "perfil")
    : nav[role];
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <Logo />
          <span>{roleNames[role]}</span>
        </div>
        <nav className="top-nav" aria-label={`Menú de ${roleNames[role]}`}>
          {elementosNav.map((item) => <button key={item.id} className={page === item.id ? "active" : ""} onClick={() => setPage(item.id)}><Icon name={item.icon} /><span>{item.label}</span></button>)}
        </nav>
        <div className="top-account">
          <div className="avatar">{iniciales(usuario.nombre_completo)}</div><div><strong>{nombreCorto(usuario.nombre_completo)}</strong><small>{roleNames[role]}</small></div>
          <button className="icon-button" aria-label="Cerrar sesión" onClick={cerrarSesion}><Icon name="logout" /></button>
        </div>
      </header>
      <div className="content">{children}</div>
      <nav className="bottom-nav" aria-label={`Menú móvil de ${roleNames[role]}`}>
        {elementosNav.map((item) => <button key={item.id} className={page === item.id ? "active" : ""} onClick={() => setPage(item.id)}><Icon name={item.icon} /><span>{item.label}</span></button>)}
      </nav>
      <button className={`assistant-trigger ${assistantOpen ? "open" : ""}`} aria-label={assistantOpen ? "Cerrar asistente" : "Abrir asistente de bienestar"} aria-expanded={assistantOpen} onClick={() => setAssistantOpen(!assistantOpen)}>
        {assistantOpen ? <Icon name="close" size={22} /> : <><Icon name="chat" size={23} /><span>Pregúntale a Nexo</span></>}
      </button>
      {assistantOpen && <WellbeingAssistant setPage={setPage} onClose={() => setAssistantOpen(false)} />}
    </div>
  );
}

export default AppShell;
