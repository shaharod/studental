import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { pageColorOf, toPalette } from "./palettes";

const css = readFileSync("src/app/palettes.css", "utf8");
const { palettes, defaultPalette } = appConfig.appearance;

/** One palette's block: name -> value. */
function valuesOf(id: string): Record<string, string> {
  const block = css.match(new RegExp(`\\[data-palette="${id}"\\] \\{\\n([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
  return Object.fromEntries([...block.matchAll(/--sd-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** Relative luminance (WCAG) of #rrggbb. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("palettes", () => {
  it("every palette in the config has a block, and every block is in the config", () => {
    const inCss = [...css.matchAll(/^\[data-palette="(\w+)"\] \{/gm)].map((m) => m[1]);
    expect(inCss).toEqual(palettes.map((p) => p.id));
  });

  it("an unknown saved value falls back to the default", () => {
    expect(toPalette("no-such-palette")).toBe(defaultPalette);
    expect(toPalette(undefined)).toBe(defaultPalette);
    for (const p of palettes) expect(toPalette(p.id)).toBe(p.id);
  });

  describe.each(palettes.map((p) => p.id))("%s", (id) => {
    const v = valuesOf(id);

    it("has every name", () => {
      expect(Object.keys(v)).toEqual(Object.keys(valuesOf(defaultPalette)));
    });

    it("the config's page color is the stylesheet's", () => {
      expect(pageColorOf(id)).toBe(v.page);
    });

    it("its pattern files exist", () => {
      for (const m of `${v["page-img"]} ${v["swatch-img"]}`.matchAll(/url\("([^"]+)"\)/g)) {
        expect(existsSync(`public${m[1]}`), m[1]).toBe(true);
      }
    });

    it.each([
      ["card-ink", "surface"],
      ["card-ink-2", "surface"],
      ["card-link", "surface"],
      ["on-accent", "accent"],
      ["appt-text", "appt"],
      ["bookable-text", "bookable"],
    ])("text %s on %s is readable (4.5:1)", (text, ground) => {
      expect(contrast(v[text], v[ground])).toBeGreaterThanOrEqual(4.5);
    });

    it("the calendar's three kinds differ in lightness: appointment < both free < only me", () => {
      expect(luminance(v.appt)).toBeLessThan(luminance(v.bookable));
      expect(luminance(v.bookable)).toBeLessThan(luminance(v["only-me"]));
    });
  });
});
