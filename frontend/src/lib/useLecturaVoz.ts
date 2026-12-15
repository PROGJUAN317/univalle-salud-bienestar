import { useCallback, useEffect, useState } from "react";

// Complemento para personas con baja visión, dislexia o dificultades de lectura.
// No reemplaza a un lector de pantalla (NVDA, VoiceOver, TalkBack): por eso inicia apagada.

const CLAVE = "nexo.lectura-voz";
const RETARDO_MOUSE = 250;

const LEIBLES =
  "button, a[href], input, select, textarea, label, h1, h2, h3, h4, p, li, dt, dd, td, th, caption";
// Los contenedores con nombre (menús, regiones) no se leen al pasar el mouse: sonarían en cada hueco.
const CON_NOMBRE =
  '[aria-label]:not(nav, aside, section, main, form, ol, ul, [role="region"], [role="tablist"], [role="dialog"])';

export function lecturaDisponible(): boolean {
  return typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";
}

function leerPreferencia(): boolean {
  try { return localStorage.getItem(CLAVE) === "si"; } catch { return false; }
}

function guardarPreferencia(activa: boolean) {
  try { localStorage.setItem(CLAVE, activa ? "si" : "no"); } catch { /* sin almacenamiento: dura lo que dure la página */ }
}

const limpiar = (texto: string) => texto.replace(/\s+/g, " ").trim();

const esCampo = (elemento: Element): elemento is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
  elemento.matches("input, select, textarea");

/** Texto de un elemento, sin lo oculto a tecnologías de apoyo ni el contenido de los campos. */
function textoVisible(elemento: Element, omitir: (hijo: Element) => boolean = () => false): string {
  const partes: string[] = [];
  for (const nodo of elemento.childNodes) {
    if (nodo.nodeType === Node.TEXT_NODE) partes.push(nodo.textContent ?? "");
    if (!(nodo instanceof Element) || nodo.getAttribute("aria-hidden") === "true") continue;
    if (esCampo(nodo) || nodo.tagName === "CODE" || omitir(nodo)) continue;
    partes.push(nodo.getAttribute("aria-label") ?? (nodo.getAttribute("alt") || textoVisible(nodo, omitir)));
  }
  return limpiar(partes.join(" "));
}

const porIds = (ids: string | null) => limpiar((ids ?? "").split(/\s+/).filter(Boolean)
  .map((id) => document.getElementById(id)).filter((e) => e !== null).map((e) => textoVisible(e)).join(" "));

/** La ayuda y el error viven dentro de la etiqueta: se leen aparte, como descripción. */
const textoEtiqueta = (etiqueta: Element) => textoVisible(etiqueta, (hijo) => hijo.tagName === "SMALL");

function valorDe(campo: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): string {
  // Una contraseña nunca se dice en voz alta.
  if (campo instanceof HTMLInputElement && campo.type === "password") return "";
  if (campo instanceof HTMLSelectElement) return campo.selectedOptions[0]?.textContent ?? "";
  if (campo.type === "date" && campo.value) {
    return new Date(`${campo.value}T12:00:00`).toLocaleDateString(idioma(), { dateStyle: "long" });
  }
  return campo.value;
}

/** Nombre accesible: aria-label, aria-labelledby, etiqueta del campo y, por último, texto visible. */
export function textoParaLeer(elemento: Element): string {
  const nombre = limpiar(elemento.getAttribute("aria-label") ?? "") || porIds(elemento.getAttribute("aria-labelledby"));
  const descripcion = porIds(elemento.getAttribute("aria-describedby"));
  if (!esCampo(elemento)) {
    const texto = nombre || (elemento.tagName === "LABEL" ? textoEtiqueta(elemento) : textoVisible(elemento));
    return [texto, descripcion].filter(Boolean).join(". ");
  }
  const etiquetas = [...(elemento.labels ?? [])].map(textoEtiqueta).join(" ");
  return [nombre || limpiar(etiquetas), limpiar(valorDe(elemento)), descripcion]
    .filter(Boolean).join(". ");
}

function elementoLeible(objetivo: EventTarget | null, porFoco: boolean): Element | null {
  if (!(objetivo instanceof Element) || objetivo.closest("code")) return null;
  if (porFoco && objetivo.matches("[aria-label], [aria-labelledby]")) return objetivo;
  const elemento = objetivo.closest(`${LEIBLES}, ${CON_NOMBRE}`);
  if (elemento) return elemento;
  // Textos sueltos (cifras, estados): solo si el propio elemento tiene texto y no está oculto.
  const tieneTexto = [...objetivo.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
  return tieneTexto && !objetivo.closest('[aria-hidden="true"]') ? objetivo : null;
}

function idioma(): string {
  const declarado = document.documentElement.lang;
  return !declarado || declarado === "es" ? "es-CO" : declarado;
}

function decir(texto: string) {
  speechSynthesis.cancel();
  if (!texto) return;
  const locucion = new SpeechSynthesisUtterance(texto);
  locucion.lang = idioma();
  locucion.rate = 1;
  // Sin una voz es-CO instalada, algunos navegadores usarían una voz en inglés.
  const voces = speechSynthesis.getVoices();
  const voz = voces.find(({ lang }) => lang.replace("_", "-") === locucion.lang)
    ?? voces.find(({ lang }) => lang.startsWith(locucion.lang.slice(0, 2)));
  if (voz) locucion.voice = voz;
  speechSynthesis.speak(locucion);
}

export function useLecturaVoz() {
  const [disponible] = useState(lecturaDisponible);
  const [activa, setActiva] = useState(() => disponible && leerPreferencia());
  const [aviso, setAviso] = useState("");

  const alternar = useCallback(() => {
    const nueva = !activa;
    const mensaje = `Lectura en voz alta ${nueva ? "activada" : "desactivada"}`;
    setActiva(nueva);
    setAviso(mensaje);
    guardarPreferencia(nueva);
    if (nueva) decir(mensaje);
    else speechSynthesis.cancel();
  }, [activa]);

  useEffect(() => {
    if (!activa) return;
    let espera = 0;
    let ultimo: Element | null = null;

    const alPasarMouse = (evento: MouseEvent) => {
      window.clearTimeout(espera);
      const elemento = elementoLeible(evento.target, false);
      if (!elemento) { ultimo = null; return; }
      if (elemento === ultimo) return;
      // El retardo evita leer todo lo que el puntero cruza.
      espera = window.setTimeout(() => {
        ultimo = elemento;
        decir(textoParaLeer(elemento));
      }, RETARDO_MOUSE);
    };
    const alEnfocar = (evento: FocusEvent) => {
      const elemento = elementoLeible(evento.target, true);
      if (!elemento || elemento === ultimo) return;
      window.clearTimeout(espera);
      ultimo = elemento;
      decir(textoParaLeer(elemento));
    };
    const alPresionarTecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      window.clearTimeout(espera);
      speechSynthesis.cancel();
    };

    document.addEventListener("mouseover", alPasarMouse);
    document.addEventListener("focusin", alEnfocar);
    // En captura: Escape también detiene la voz cuando un modal atiende la tecla.
    document.addEventListener("keydown", alPresionarTecla, true);
    return () => {
      window.clearTimeout(espera);
      document.removeEventListener("mouseover", alPasarMouse);
      document.removeEventListener("focusin", alEnfocar);
      document.removeEventListener("keydown", alPresionarTecla, true);
      speechSynthesis.cancel();
    };
  }, [activa]);

  return { disponible, activa, aviso, alternar };
}
