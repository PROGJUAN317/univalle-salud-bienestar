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