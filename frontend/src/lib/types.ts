export type Role = "paciente" | "profesional" | "administrador";
export type EspecialidadProfesional = "psicologia" | "odontologia";
export type ProfesionalConsulta = {
  id: string;
  nombre_completo: string;
  especialidad: EspecialidadProfesional;
};
export type EspecialidadesRespuesta = { especialidades: EspecialidadProfesional[] };
export type ProfesionalesRespuesta = { profesionales: ProfesionalConsulta[] };
export type DisponibilidadProfesionalRespuesta = { fecha: string; horarios: string[] };
export type EstadoEvento = "activo" | "cancelado";
export type Evento = {
  id: string;
  nombre: string;
  descripcion: string | null;
  fecha_hora: string;
  cupos: number;
  estado: EstadoEvento;
  cupos_ocupados: number;
  cupos_restantes: number;
};
export type EventosRespuesta = { eventos: Evento[] };
export type EventoRespuesta = { evento: Evento };
export type Page =
  | "inicio"
  | "registro"
  | "agendar"
  | "citas"
  | "eventos"
  | "cronograma"
  | "panel"
  | "profesionales"
  | "representacion"
  | "admin-eventos"
  | "perfil"
  | "inscripciones"
  | "usuarios"
  | "bitacora";

/** Perfil público que devuelve GET /api/auth/yo (ocho campos, ver docs/autenticacion.md). */
export type Usuario = {
  id: number | string;
  nombre_completo: string;
  correo: string;
  tipo_documento: "CC" | "TI" | "CE" | "PA";
  numero_documento: string;
  rol: Role;
  vinculo: "estudiante" | "trabajador";
  debe_cambiar_contrasena: boolean;
};
