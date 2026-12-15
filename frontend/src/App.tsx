import { useEffect, useMemo, useState } from "react";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import AppShell from "@/components/AppShell";
import { EstadoCarga, EstadoError } from "@/components/ui";
import { nav } from "@/lib/nav";
import { useEnfoqueAlCambiar, useTituloPantalla } from "@/lib/pantalla";
import type { Page, Role } from "@/lib/types";
import Login from "@/pages/Login";
import Perfil from "@/pages/Perfil";
import Register from "@/pages/Register";
import Welcome from "@/pages/Welcome";
import AdminPanel from "@/pages/admin/AdminPanel";
import Professionals from "@/pages/admin/Professionals";
import Appointments from "@/pages/citas/Appointments";
import Bitacora from "@/pages/admin/Bitacora";
import Representation from "@/pages/citas/Representation";
import Schedule from "@/pages/citas/Schedule";
import ScheduleGrid from "@/pages/citas/ScheduleGrid";
import Events from "@/pages/eventos/Events";
import MisInscripciones from "@/pages/eventos/MisInscripciones";
import Usuarios from "@/pages/admin/Usuarios";

const paginaInicial: Record<Role, Page> = { paciente: "inicio", profesional: "cronograma", administrador: "panel" };

/** Pantallas con sesión iniciada. Para agregar una pantalla: nuevo valor en `Page` (lib/types.ts),
 *  entrada en `nav` (lib/nav.ts) y un `if` aquí. */
function Aplicacion() {
  const { usuario } = useAuth();
  const role = usuario!.rol;
  const [seleccion, setPage] = useState<Page | null>(() => (
    usuario!.debe_cambiar_contrasena ? "perfil" : null
  ));
  const page = usuario!.debe_cambiar_contrasena ? "perfil" : seleccion ?? paginaInicial[role];
  useTituloPantalla(nav[role].find((item) => item.id === page)?.label);
  useEnfoqueAlCambiar(page, "main h1");

  // Sin el filtro, un administrador recibiría las inscripciones de todas las personas.
  const rutaInscripciones = role === "administrador"
    ? `/inscripciones?usuario_id=${encodeURIComponent(String(usuario!.id))}` : "/inscripciones";

  const content = useMemo(() => {
    if (role === "administrador" && page === "panel") return <AdminPanel setPage={setPage} />;
    if (page === "perfil") return <Perfil />;
    if (page === "inicio") return <Welcome setPage={setPage} />;
    if (page === "agendar") return <Schedule role={role} onDone={() => setPage("citas")} />;
    if (page === "citas") return <Appointments role={role} onReschedule={() => setPage("agendar")} />;
    if (page === "eventos") return <Events rutaInscripciones={rutaInscripciones} />;
    if (page === "inscripciones") return <MisInscripciones onVolverEventos={() => setPage("eventos")} />;
    if (page === "cronograma") return <ScheduleGrid />;
    if (page === "profesionales") return <Professionals />;
    if (page === "representacion") return <Representation onVerCitas={() => setPage("citas")} />;
    if (page === "admin-eventos") return <Events admin />;
    if (role === "administrador" && page === "usuarios") return <Usuarios />;
    if (role === "administrador" && page === "bitacora") return <Bitacora />;
    return <Welcome setPage={setPage} />;
  }, [page, role, rutaInscripciones]);

  return <AppShell page={page} setPage={setPage}>{content}</AppShell>;
}

function Raiz() {
  const { estado, errorPerfil, usuario, cerrarSesion, reintentarPerfil } = useAuth();
  const [vista, setVista] = useState<"login" | "registro">("login");
  const [tras, setTras] = useState<{ aviso: string; documento: { tipo_documento: string; numero_documento: string } } | null>(null);

  useTituloPantalla(
    estado === "anonimo" ? (vista === "registro" ? "Crear cuenta" : "Iniciar sesión") : undefined,
  );
  // La primera carga no mueve el foco; entrar, salir o ir al registro sí lo lleva al título nuevo.
  useEnfoqueAlCambiar(estado === "cargando" ? null : estado === "anonimo" ? vista : estado, "main h1");

  if (estado === "cargando") {
    return (
      <main className="auth-page auth-loading-page">
        <EstadoCarga mensaje="Cargando…" />
      </main>
    );
  }
  if (estado === "error") {
    return (
      <main className="auth-page auth-loading-page">
        <EstadoError
          mensaje={errorPerfil}
          onReintentar={() => { void reintentarPerfil(); }}
          onCerrarSesion={cerrarSesion}
        />
      </main>
    );
  }
  if (estado === "autenticado") {
    const rolValido = usuario?.rol === "paciente"
      || usuario?.rol === "profesional"
      || usuario?.rol === "administrador";
    if (!rolValido) {
      return (
        <main className="auth-page">
          <p className="error-note" role="alert">No se pudo determinar el rol de la cuenta.</p>
          <button className="btn primary" type="button" onClick={cerrarSesion}>Cerrar sesión</button>
        </main>
      );
    }
    return <Aplicacion />;
  }
  if (vista === "registro") {
    return <Register onBack={() => setVista("login")} onDone={(aviso, documento) => { setTras({ aviso, documento }); setVista("login"); }} />;
  }
  return <Login aviso={tras?.aviso} inicial={tras?.documento} onRegister={() => { setTras(null); setVista("registro"); }} />;
}

export default function App() {
  // Luz que sigue al cursor (diseño original): actualiza --cursor-x/--cursor-y en <html>.
  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    const followPointer = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty("--cursor-x", `${event.clientX}px`);
        root.style.setProperty("--cursor-y", `${event.clientY}px`);
      });
    };
    window.addEventListener("pointermove", followPointer, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", followPointer);
    };
  }, []);

  return <AuthProvider><Raiz /></AuthProvider>;
}
