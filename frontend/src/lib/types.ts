
export type Role = "paciente" | "profesional" | "administrador";

export type EspecialidadProfesional = "psicologia" | "odontologia";

export type ProfesionalConsulta = {
  id: string;
  nombre_completo: string;
  especialidad: EspecialidadProfesional;
};

export type EspecialidadesRespuesta = {
  especialidades: EspecialidadProfesional[];
};

export type ProfesionalesRespuesta = {
  profesionales: ProfesionalConsulta[];
};

/** Respuesta 201 de POST /api/profesionales: la contraseña temporal solo llega esta vez. */
export type CrearProfesionalRespuesta = {
  profesional: ProfesionalConsulta & { usuario_id: string };
  contrasena_temporal: string;
};

export type DisponibilidadProfesionalRespuesta = {
  fecha: string;
  horarios: string[];
};

/** GET /api/usuarios?documento=: datos mínimos, sin rol ni estado de la cuenta. */
export type UsuarioEncontrado = {
  id: string;
  nombre_completo: string;
  tipo_documento: "CC" | "TI" | "CE" | "PA";
  numero_documento: string;
};

export type BuscarUsuariosRespuesta = { usuarios: UsuarioEncontrado[] };

export type UsuarioModificado = { id: string; nombre_completo: string; rol: Role; activo: boolean };

/** Respuesta 200 de PATCH /api/usuarios/:id/rol y /estado. */
export type UsuarioModificadoRespuesta = { usuario: UsuarioModificado };

/** GET /api/metricas: solo conteos. por_rol y por_vinculo cuentan cuentas activas. */
export type Metricas = {
  usuarios: {
    activos: number;
    inactivos: number;
    por_rol: Record<Role, number>;
    por_vinculo: Record<"estudiante" | "trabajador", number>;
  };
  citas: {
    por_estado: Record<"activa" | "cancelada", number>;
    proximas: number;
    proximas_por_especialidad: Record<EspecialidadProfesional, number>;
  };
  eventos: { proximos: number; cupos: number; cupos_ocupados: number };
};

export type MetricasRespuesta = { metricas: Metricas };

export type RegistroAuditoria = {
  id: string;
  ocurrido_en: string;
  accion: string;
  entidad: string;
  entidad_id: string;
  origen: "autogestion" | "administrativa";
  actor_id: string;
  actor_nombre: string | null;
  titular_id: string | null;
  titular_nombre: string | null;
};

/** GET /api/auditoria: del registro más reciente al más antiguo. */
export type AuditoriaRespuesta = { registros: RegistroAuditoria[]; pagina: number; limite: number; total: number };

export type CrearCitaPayload = {
  /** Solo administradores: persona a cuyo nombre queda la cita. */
  titular_id?: string;
  profesional_id: string;
  inicio: string;
  motivo?: string;
};
export type EstadoCita = "activa" | "cancelada";

export type CitaDetalle = {
  id: string | number;
  paciente_id: string | number;
  paciente_nombre: string;
  profesional_id: string | number;
  inicio: string;
  fin: string;
  motivo: string | null;
  estado: EstadoCita;
  origen: "autogestion" | "administrativa";
  creada_por_id: string | number;
  cancelada_por_id: string | number | null;
  cancelada_en: string | null;
  motivo_cancelacion: string | null;
  creado_en: string;
};

/** POST /api/citas no repite el nombre del paciente. */
export type CitaCreada = Omit<CitaDetalle, "estado" | "paciente_nombre"> & { estado: "activa" };

export type CrearCitaRespuesta = {
  cita: CitaCreada;
};

export type ListarCitasRespuesta = {
  datos: CitaDetalle[];
  pagina: number;
  limite: number;
  total: number;
};

export type DetalleCitaRespuesta = { cita: CitaDetalle };

export type CronogramaCita = CitaDetalle;

export type CronogramaRespuesta = { citas: CronogramaCita[] };

export type DetalleCitaProfesionalRespuesta = { cita: CronogramaCita };

export type ReprogramarCitaPayload = { inicio: string; motivo: string };
export type CancelarCitaPayload = { motivo: string };
export type ReprogramarCitaRespuesta = { cita: CronogramaCita };
export type CancelarCitaRespuesta = { cita: CronogramaCita };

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

export type EventosRespuesta = {
  eventos: Evento[];
};

export type EventoRespuesta = {
  evento: Evento;
};

export type EstadoInscripcion = "activa" | "cancelada";

export type Inscripcion = {
  id: string;
  estado: EstadoInscripcion;
  evento: {
    id: string;
    nombre: string;
    fecha_hora: string;
    estado: EstadoEvento;
  };
};

export type InscripcionesRespuesta = {
  inscripciones: Inscripcion[];
};

export type InscripcionRespuesta = {
  inscripcion: {
    id: string;
    estado: EstadoInscripcion;
  };
};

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