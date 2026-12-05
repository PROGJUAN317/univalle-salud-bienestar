/** "María Camila Torres" → "MC" */
export function iniciales(nombreCompleto: string): string {
  const partes = nombreCompleto.trim().split(/\s+/).filter(Boolean);
  return (partes.slice(0, 2).map((p) => p[0]).join("") || "?").toUpperCase();
}

/** "María Camila Torres" → "María Camila" (los dos primeros términos, suficientes para saludar). */
export function nombreCorto(nombreCompleto: string): string {
  return nombreCompleto.trim().split(/\s+/).slice(0, 2).join(" ");
}
