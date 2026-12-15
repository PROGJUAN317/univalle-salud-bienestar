import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// jsdom no calcula posiciones ni tamaños: aquí se protegen las reglas CSS que evitan fallos ya
// comprobados en navegador. No reemplaza la revisión visual.
const css = readFileSync("src/index.css", "utf8").replace(/\r\n/g, "\n");

function luminancia(hex: string): number {
  const [r, g, b] = hex.match(/\w\w/g)!.map((par) => {
    const canal = parseInt(par, 16) / 255;
    return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(color: string, fondo: string): number {
  const [mayor, menor] = [luminancia(color), luminancia(fondo)].sort((a, b) => b - a);
  return (mayor + 0.05) / (menor + 0.05);
}

/** Valor real de una variable de :root, o el color literal si no es variable. */
function color(valor: string): string {
  if (!valor.startsWith("--")) return valor;
  const encontrado = css.match(new RegExp(`${valor}: (#[0-9a-f]{6});`, "i"));
  if (!encontrado) throw new Error(`No existe la variable ${valor}`);
  return encontrado[1];
}

// Reemplaza a la regla color-contrast de axe, que jsdom no puede evaluar porque no pinta la página.
describe("contraste de la paleta (WCAG 1.4.3 y 1.4.11)", () => {
  it.each([
    ["texto principal sobre el fondo", "--ink", "--cream", 4.5],
    ["texto secundario sobre el fondo", "--muted", "--cream", 4.5],
    ["texto secundario sobre blanco", "--muted", "--paper", 4.5],
    ["texto secundario sobre azul claro", "--muted", "#e8f0ff", 4.5],
    ["texto blanco en el botón principal", "--paper", "--red", 4.5],
    ["texto rojo sobre blanco", "--red", "--paper", 4.5],
    ["texto rojo sobre el fondo", "--red", "--cream", 4.5],
    ["texto rojo sobre rosado", "--red", "#fde8ea", 4.5],
    ["texto blanco sobre azul oscuro", "--paper", "--ink", 4.5],
    ["mensaje de error", "#a51f2b", "--paper", 4.5],
    ["borde de campos", "--blue", "--paper", 3],
    ["borde de campos sobre el fondo", "--blue", "--cream", 3],
    ["anillo de foco", "--ink", "--cream", 3],
    ["borde de la opción elegida", "--squirrel", "#f7faff", 3],
  ])("%s", (_uso, primerPlano, fondo, minimo) => {
    expect(contraste(color(primerPlano), color(fondo))).toBeGreaterThanOrEqual(minimo);
  });

  it("la sigla de la especialidad usa un color legible", () => {
    expect(css).toMatch(/\.choice-art \{[^}]*color: var\(--ink\)/);
  });
});

describe("reglas de estilo que protegen la accesibilidad", () => {
  it("la animación de .content no queda aplicada al terminar, para no atrapar los modales", () => {
    const [, animacion] = css.match(/^\.content \{ animation: ([^;]+);/m) ?? [];

    expect(animacion).toContain("content-in");
    expect(animacion).not.toMatch(/\b(both|forwards)\b/);
  });

  it("ninguna regla oculta el botón de cerrar sesión en celular", () => {
    const ocultas = [...css.matchAll(/([^{}]+)\{ display: none; \}/g)].map(([, selector]) => selector);

    expect(ocultas.length).toBeGreaterThan(0);
    expect(ocultas.join()).not.toContain(".top-account > .icon-button");
  });

  it("las acciones de una cita pasan a otra línea si no caben", () => {
    expect(css).toMatch(/\.appointment-card \.row-actions \{[^}]*flex-wrap: wrap/);
  });

  it("reserva espacio para que las barras fijas no tapen el elemento con foco", () => {
    expect(css.match(/scroll-padding(-top)?:/g)).toHaveLength(3);
  });

  it("el menú superior no se centra recortando el primer botón", () => {
    expect(css).not.toMatch(/\.top-nav \{[^}]*justify-content: center/);
  });
});
