import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// jsdom no calcula posiciones ni tamaños: aquí se protegen las reglas CSS que evitan fallos ya
// comprobados en navegador. No reemplaza la revisión visual.
const css = readFileSync("src/index.css", "utf8").replace(/\r\n/g, "\n");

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

  it("el menú superior no se centra recortando el primer botón", () => {
    expect(css).not.toMatch(/\.top-nav \{[^}]*justify-content: center/);
  });
});
