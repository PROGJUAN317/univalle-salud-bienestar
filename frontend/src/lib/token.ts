/** Momento (ms) en que vence un JWT, o null si no se puede leer. Solo sirve para avisar: quien valida es el servidor. */
export function expiracionDe(token: string | null): number | null {
  try {
    const cuerpo = token!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(cuerpo)) as { exp?: unknown };
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}
