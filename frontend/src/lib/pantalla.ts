import { useEffect, useRef } from "react";
import type { RefObject } from "react";

const APLICACION = "nexo UV · Salud y Bienestar";

/** Título de la pestaña del navegador: es lo primero que anuncia un lector de pantalla. */
export function useTituloPantalla(titulo: string | undefined) {
  useEffect(() => {
    document.title = titulo ? `${titulo} · ${APLICACION}` : APLICACION;
  }, [titulo]);
}

/** Lleva el foco al encabezado para que teclado y lector de pantalla sigan desde la pantalla nueva. */
export function enfocarEncabezado(selector: string, contenedor: ParentNode = document) {
  const encabezado = contenedor.querySelector<HTMLElement>(selector);
  if (!encabezado) return;
  if (!encabezado.hasAttribute("tabindex")) encabezado.tabIndex = -1;
  encabezado.focus();
}

/** Devuelve el foco a `elemento`; si ya no existe o quedó deshabilitado, va al título de la pantalla. */
export function devolverFoco(elemento: HTMLElement | null) {
  if (!elemento) return;
  if (elemento.isConnected) elemento.focus();
  if (document.activeElement !== elemento) enfocarEncabezado("main h1");
}

/** Enfoca el encabezado cuando `clave` cambia. Con null (todavía cargando) no hay pantalla que enfocar,
 *  así que la primera carga de la página no mueve el foco. */
export function useEnfoqueAlCambiar(
  clave: string | number | null,
  selector: string,
  contenedor?: RefObject<HTMLElement | null>,
) {
  const anterior = useRef(clave);
  useEffect(() => {
    if (anterior.current === clave) return;
    const habiaPantalla = anterior.current !== null;
    anterior.current = clave;
    if (clave === null || !habiaPantalla) return;
    enfocarEncabezado(selector, contenedor?.current ?? document);
  }, [clave, selector, contenedor]);
}
