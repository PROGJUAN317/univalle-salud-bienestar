import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { mensajeDeError, seAtiendeGlobalmente } from "@/lib/errores";

type Estado<T> = { clave: string; datos?: T; error?: string };

/** GET que se repite al cambiar la ruta. Descarta las respuestas de rutas anteriores. */
export function useConsulta<T>(ruta: string, errorAlternativo: string) {
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState<Estado<T> | null>(null);
  const clave = `${intento} ${ruta}`;

  useEffect(() => {
    let vigente = true;
    api.get<T>(ruta).then(
      (datos) => { if (vigente) setEstado({ clave, datos }); },
      (error: unknown) => {
        if (vigente && !seAtiendeGlobalmente(error)) setEstado({ clave, error: mensajeDeError(error, errorAlternativo) });
      },
    );
    return () => { vigente = false; };
  }, [clave, ruta, errorAlternativo]);

  const actual = estado?.clave === clave ? estado : null;
  return { datos: actual?.datos, error: actual?.error, reintentar: () => setIntento((n) => n + 1) };
}
