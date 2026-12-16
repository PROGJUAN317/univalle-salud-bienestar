const TIPOS_DOCUMENTO = new Set(["CC", "TI", "CE", "PA"]);
const VINCULOS = new Set(["estudiante", "trabajador"]);
const ESPECIALIDADES = new Set(["psicologia", "odontologia"]);
const FORMATO_DOCUMENTO = /^[A-Za-z0-9]{4,20}$/;
const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export type DatosRegistroParaValidar = {
  tipo_documento: string;
  numero_documento: string;
  nombre_completo: string;
  correo: string;
  fecha_nacimiento: string;
  vinculo: string;
  contrasena: string;
};

export type DatosLoginParaValidar = Pick<DatosRegistroParaValidar, "tipo_documento" | "numero_documento" | "contrasena">;

export type DatosProfesionalParaValidar = Pick<
  DatosRegistroParaValidar,
  "tipo_documento" | "numero_documento" | "nombre_completo" | "correo" | "fecha_nacimiento"
> & { especialidad: string };
export type CampoProfesional = keyof DatosProfesionalParaValidar;

export type CampoRegistro = keyof DatosRegistroParaValidar;
export type CampoLogin = keyof DatosLoginParaValidar;
export type ErroresValidacion<T extends string> = Partial<Record<T, string>>;
export type DatosCambioContrasena = {
  contrasena_actual: string;
  contrasena_nueva: string;
  confirmar_contrasena: string;
};
export type CampoCambioContrasena = keyof DatosCambioContrasena;

export function fechaActualBogota(ahora: Date): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ahora);
  const valores: Record<string, string> = {};

  for (const parte of partes) {
    if (parte.type !== "literal") valores[parte.type] = parte.value;
  }

  return `${valores.year}-${valores.month}-${valores.day}`;
}

function validarTipoDocumento(valor: string): string | undefined {
  if (!TIPOS_DOCUMENTO.has(valor)) return "Elige CC, TI, CE o PA como tipo de documento.";
}

export function validarNumeroDocumento(valor: string): string | undefined {
  if (!FORMATO_DOCUMENTO.test(valor)) {
    return "Escribe entre 4 y 20 letras o números, sin espacios ni símbolos.";
  }
}

function validarNombreCompleto(valor: string): string | undefined {
  if (!valor.trim()) return "Escribe tu nombre completo.";
}

function validarCorreo(valor: string): string | undefined {
  if (!FORMATO_CORREO.test(valor)) return "Escribe un correo electrónico válido.";
  if (!valor.toLowerCase().endsWith("@correounivalle.edu.co")) {
    return "Usa un correo que termine en @correounivalle.edu.co.";
  }
}

function validarFechaNacimiento(valor: string, hoyBogota: string): string | undefined {
  if (!valor) return "Elige la fecha de nacimiento.";
  if (!FORMATO_FECHA.test(valor)) return "Escribe la fecha con el formato AAAA-MM-DD.";

  const fechaUtc = new Date(`${valor}T00:00:00.000Z`);
  if (!Number.isFinite(fechaUtc.getTime()) || fechaUtc.toISOString().slice(0, 10) !== valor) {
    return "Escribe una fecha de nacimiento existente.";
  }
  if (valor > hoyBogota) return "La fecha de nacimiento no puede ser futura.";
}

function validarVinculo(valor: string): string | undefined {
  if (!VINCULOS.has(valor)) return "Elige estudiante o trabajador como vínculo.";
}

function validarContrasenaRegistro(valor: string): string | undefined {
  if (valor.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (!/\p{L}/u.test(valor)) return "La contraseña debe incluir al menos una letra.";
  if (!/\d/.test(valor)) return "La contraseña debe incluir al menos un número.";
}

function validarContrasenaLogin(valor: string): string | undefined {
  if (valor.length < 1) return "Escribe tu contraseña.";
}

export function validarRegistro(datos: DatosRegistroParaValidar, hoyBogota: string): ErroresValidacion<CampoRegistro> {
  const errores: ErroresValidacion<CampoRegistro> = {};
  const reglas: [CampoRegistro, string | undefined][] = [
    ["tipo_documento", validarTipoDocumento(datos.tipo_documento)],
    ["numero_documento", validarNumeroDocumento(datos.numero_documento)],
    ["nombre_completo", validarNombreCompleto(datos.nombre_completo)],
    ["correo", validarCorreo(datos.correo)],
    ["fecha_nacimiento", validarFechaNacimiento(datos.fecha_nacimiento, hoyBogota)],
    ["vinculo", validarVinculo(datos.vinculo)],
    ["contrasena", validarContrasenaRegistro(datos.contrasena)],
  ];

  for (const [campo, mensaje] of reglas) {
    if (mensaje) errores[campo] = mensaje;
  }

  return errores;
}

/** Datos que un administrador escribe sobre otra persona al crear un profesional. */
export function validarProfesional(
  datos: DatosProfesionalParaValidar,
  hoyBogota: string,
): ErroresValidacion<CampoProfesional> {
  const errores: ErroresValidacion<CampoProfesional> = {};
  const reglas: [CampoProfesional, string | undefined][] = [
    ["nombre_completo", datos.nombre_completo.trim() ? undefined : "Escribe el nombre completo."],
    ["especialidad", ESPECIALIDADES.has(datos.especialidad)
      ? undefined : "Elige psicología u odontología como especialidad."],
    ["tipo_documento", validarTipoDocumento(datos.tipo_documento)],
    ["numero_documento", validarNumeroDocumento(datos.numero_documento)],
    ["correo", validarCorreo(datos.correo)],
    ["fecha_nacimiento", validarFechaNacimiento(datos.fecha_nacimiento, hoyBogota)],
  ];

  for (const [campo, mensaje] of reglas) {
    if (mensaje) errores[campo] = mensaje;
  }

  return errores;
}

export function validarLogin(datos: DatosLoginParaValidar): ErroresValidacion<CampoLogin> {
  const errores: ErroresValidacion<CampoLogin> = {};
  const reglas: [CampoLogin, string | undefined][] = [
    ["tipo_documento", validarTipoDocumento(datos.tipo_documento)],
    ["numero_documento", validarNumeroDocumento(datos.numero_documento)],
    ["contrasena", validarContrasenaLogin(datos.contrasena)],
  ];

  for (const [campo, mensaje] of reglas) {
    if (mensaje) errores[campo] = mensaje;
  }

  return errores;
}

export function validarCambioContrasena(
  datos: DatosCambioContrasena,
): ErroresValidacion<CampoCambioContrasena> {
  const errores: ErroresValidacion<CampoCambioContrasena> = {};
  if (!datos.contrasena_actual) errores.contrasena_actual = "Escribe tu contraseña actual.";

  const errorNueva = validarContrasenaRegistro(datos.contrasena_nueva);
  if (errorNueva) {
    errores.contrasena_nueva = errorNueva;
  } else if (datos.contrasena_nueva === datos.contrasena_actual) {
    errores.contrasena_nueva = "La nueva contraseña debe ser diferente de la actual.";
  }

  if (datos.confirmar_contrasena !== datos.contrasena_nueva) {
    errores.confirmar_contrasena = "Las contraseñas no coinciden.";
  }

  return errores;
}