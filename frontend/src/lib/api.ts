// Cliente HTTP único del front. Todas las pantallas hablan con el backend a través de aquí.
//
//   const { token } = await api.post<{ token: string }>("/auth/login", datos);
//   const eventos   = await api.get<Evento[]>("/eventos");        // agrega solo el token
//
// Convenciones del backend (ver docs/autenticacion.md):
//  - Rutas bajo /api, JSON en ambos sentidos.
//  - Errores: { error: { codigo, mensaje, detalles?: [{ campo, mensaje }] } }.
//  - Sesión: cabecera "Authorization: Bearer <token>" (JWT de 8 horas).

const BASE = "/api";
const CLAVE_TOKEN = "nexo.token";

export type DetalleError = { campo: string; mensaje: string };

/** Error ya interpretado: `mensaje` es apto para mostrarlo tal cual a la persona usuaria. */
export class ApiError extends Error {
  status: number;
  codigo: string;
  detalles: DetalleError[];
  reintentarEn: number | undefined;
  esCambioContrasenaRequerido: boolean;
  constructor(status: number, codigo: string, mensaje: string, detalles: DetalleError[] = [], reintentarEn?: number) {
    super(mensaje);
    this.name = "ApiError";
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
    this.reintentarEn = reintentarEn;
    this.esCambioContrasenaRequerido = status === 403 && codigo === "CAMBIO_CONTRASENA_REQUERIDO";
  }
  /** Mensaje del servidor para un campo concreto (errores 400 DATOS_INVALIDOS). */
  mensajeDe(campo: string): string | undefined {
    return this.detalles.find((d) => d.campo === campo)?.mensaje;
  }
}

// --- Token de sesión -------------------------------------------------------
// sessionStorage: sobrevive a recargar la pestaña pero no a cerrarla (equipos compartidos del campus).
export const sesion = {
  leer: (): string | null => {
    try { return sessionStorage.getItem(CLAVE_TOKEN); } catch { return null; }
  },
  guardar: (token: string) => {
    try { sessionStorage.setItem(CLAVE_TOKEN, token); } catch { /* sin almacenamiento: la sesión dura lo que dure la página */ }
  },
  borrar: () => {
    try { sessionStorage.removeItem(CLAVE_TOKEN); } catch { /* nada que borrar */ }
  },
};

// El AuthProvider se suscribe aquí para cerrar sesión cuando el servidor responde 401 con token vencido.
type Oyente = () => void;
let alExpirarSesion: Oyente | null = null;
export const onSesionExpirada = (fn: Oyente | null) => { alExpirarSesion = fn; };
let alRequerirCambioContrasena: Oyente | null = null;
export const onCambioContrasenaRequerido = (fn: Oyente | null) => {
  alRequerirCambioContrasena = fn;
};

const CODIGOS_SESION_INVALIDA = new Set(["SESION_EXPIRADA", "SESION_NO_VALIDA"]);

function segundosParaReintento(valor: string | null): number | undefined {
  if (!valor?.trim()) return undefined;

  const segundos = Number(valor);
  if (Number.isFinite(segundos) && segundos >= 0) return Math.ceil(segundos);

  const fecha = Date.parse(valor);
  if (!Number.isFinite(fecha)) return undefined;
  return Math.max(0, Math.ceil((fecha - Date.now()) / 1000));
}

async function solicitar<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  const cabeceras: Record<string, string> = { Accept: "application/json" };
  if (cuerpo !== undefined) cabeceras["Content-Type"] = "application/json";
  const token = sesion.leer();
  if (token) cabeceras.Authorization = `Bearer ${token}`;

  let respuesta: Response;
  try {
    respuesta = await fetch(`${BASE}${ruta}`, {
      method: metodo,
      headers: cabeceras,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    throw new ApiError(0, "SIN_CONEXION", "No pudimos conectarnos con el servidor. Revisa tu conexión e intenta de nuevo.");
  }

  const texto = await respuesta.text();
  let datos: unknown = null;
  if (texto) { try { datos = JSON.parse(texto); } catch { datos = null; } }

  if (!respuesta.ok) {
    const e = (datos as { error?: { codigo?: string; mensaje?: string; detalles?: DetalleError[] } } | null)?.error;
    const error = new ApiError(
      respuesta.status,
      e?.codigo ?? "ERROR_DESCONOCIDO",
      e?.mensaje ?? "Ocurrió un error inesperado. Intenta de nuevo.",
      e?.detalles ?? [],
      respuesta.status === 429 ? segundosParaReintento(respuesta.headers.get("Retry-After")) : undefined,
    );
    // Un 401 de sesión inválida/vencida en una ruta protegida cierra la sesión local.
    // (El 401 CREDENCIALES_INVALIDAS del login NO entra aquí: es un error de formulario.)
    if (respuesta.status === 401 && CODIGOS_SESION_INVALIDA.has(error.codigo)) alExpirarSesion?.();
    if (error.esCambioContrasenaRequerido) alRequerirCambioContrasena?.();
    throw error;
  }
  return datos as T;
}

export const api = {
  get: <T>(ruta: string) => solicitar<T>("GET", ruta),
  post: <T>(ruta: string, cuerpo?: unknown) => solicitar<T>("POST", ruta, cuerpo ?? {}),
  put: <T>(ruta: string, cuerpo?: unknown) => solicitar<T>("PUT", ruta, cuerpo ?? {}),
  patch: <T>(ruta: string, cuerpo?: unknown) => solicitar<T>("PATCH", ruta, cuerpo ?? {}),
  delete: <T>(ruta: string) => solicitar<T>("DELETE", ruta),
};
