import type { Role, Page } from "@/lib/types";

export const roleNames: Record<Role, string> = {
  paciente: "Usuario",
  profesional: "Profesional",
  administrador: "Administrador",
};

export const nav: Record<Role, { id: Page; label: string; icon: string }[]> = {
  paciente: [
    { id: "inicio", label: "Inicio", icon: "home" },
    { id: "agendar", label: "Agendar cita", icon: "calendar" },
    { id: "citas", label: "Mis citas", icon: "clock" },
    { id: "eventos", label: "Eventos", icon: "spark" },
    { id: "inscripciones", label: "Mis inscripciones", icon: "check" },
    { id: "perfil", label: "Perfil", icon: "user" },
  ],
  profesional: [
    { id: "inicio", label: "Inicio", icon: "home" },
    { id: "cronograma", label: "Cronograma", icon: "calendar" },
    { id: "agendar", label: "Agendar cita", icon: "plus" },
    { id: "citas", label: "Mis citas", icon: "clock" },
    { id: "eventos", label: "Eventos", icon: "spark" },
    { id: "inscripciones", label: "Mis inscripciones", icon: "check" },
    { id: "perfil", label: "Perfil", icon: "user" },
  ],
  administrador: [
    { id: "panel", label: "Panel", icon: "grid" },
    { id: "representacion", label: "Agendar por alguien", icon: "users" },
    { id: "citas", label: "Citas", icon: "calendar" },
    { id: "profesionales", label: "Profesionales", icon: "user" },
    { id: "admin-eventos", label: "Eventos", icon: "spark" },
    { id: "inscripciones", label: "Mis inscripciones", icon: "check" },
    { id: "usuarios", label: "Usuarios", icon: "users" },
    { id: "bitacora", label: "Bitácora", icon: "clock" },
    { id: "perfil", label: "Perfil", icon: "user" },
  ],
};
