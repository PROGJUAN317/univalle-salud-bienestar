import { ApiError } from "@/lib/api";

/** Los 401 y el cambio de contraseña obligatorio ya se atienden de forma global. */
export const seAtiendeGlobalmente = (error: unknown) =>
  error instanceof ApiError && (error.status === 401 || error.esCambioContrasenaRequerido);

/** Mensaje del servidor, con la espera si hubo límite de intentos; si no es de la API, el alternativo. */
export function mensajeDeError(error: unknown, alternativa: string): string {
  if (!(error instanceof ApiError)) return alternativa;
  return error.reintentarEn === undefined
    ? error.message
    : `${error.message} Puedes intentarlo de nuevo en ${error.reintentarEn} segundos.`;
}
