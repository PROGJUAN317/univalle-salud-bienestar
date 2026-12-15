import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const archivos = {
  "index.css": new URL("./index.css", import.meta.url),
  "index.html": new URL("../index.html", import.meta.url),
};

describe("recursos locales", () => {
  it.each(Object.entries(archivos))(
    "no incluye URLs HTTP(S) en %s",
    (_nombre, url) => {
      expect(readFileSync(url, "utf8")).not.toMatch(/https?:\/\//i);
    },
  );
});
describe("fuentes en la compilación", () => {
  it("no se incrustan como data:, que la CSP (font-src) bloquearía", async () => {
    const { default: config } = await import("../vite.config");
    const limite = config.build?.assetsInlineLimit;
    expect(typeof limite).toBe("function");
    const decidir = limite as (archivo: string, contenido: Buffer) => boolean | undefined;
    for (const archivo of ["lato-latin-400.woff2", "poppins-latin-ext-700.woff"]) {
      expect(decidir(archivo, Buffer.alloc(10))).toBe(false);
    }
    expect(decidir("logo.svg", Buffer.alloc(10))).toBeUndefined();
  });
});
