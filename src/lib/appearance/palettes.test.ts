import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { pageColorOf, paletteToShow, toPalette } from "./palettes";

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

/** The darkest thing text on the page can sit on: the page's color, or with a pattern its darkest color
 *  under the white veil and the saturate filter (page-veil, page-filter). */
function pageGround(v: Record<string, string>): string {
  const svg = v["page-img"].match(/url\("([^"]+\.svg)"\)/)?.[1];
  if (!svg) return v.page;
  const veil = Number(v["page-veil"].match(/rgb\(255 255 255 \/ ([\d.]+)\)/)?.[1] ?? 0);
  const sat = Number(v["page-filter"].match(/saturate\(([\d.]+)\)/)?.[1] ?? 1);
  const shown = [...readFileSync(`public${svg}`, "utf8").matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})/g)].map(([, hex]) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) * (1 - veil) + 255 * veil);
    const grey = 0.213 * r + 0.715 * g + 0.072 * b;
    return `#${[r, g, b].map((c) => Math.min(255, Math.max(0, Math.round(grey + (c - grey) * sat))).toString(16).padStart(2, "0")).join("")}`;
  });
  return shown.sort((a, b) => luminance(a) - luminance(b))[0];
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

  it("the profile's palette wins, except in an old page copy: there this device's newer choice does", () => {
    const [a, b, c] = palettes.map((p) => p.id);
    expect(paletteToShow({ saved: b, drawnWith: null, cookie: null })).toBe(b); // first login on this device
    expect(paletteToShow({ saved: b, drawnWith: a, cookie: a })).toBe(b); // changed on another device
    expect(paletteToShow({ saved: a, drawnWith: a, cookie: b })).toBe(b); // page copy from before the change
    expect(paletteToShow({ saved: a, drawnWith: null, cookie: c })).toBe(c);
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
      ["card-ink-2", "surface-2"],
      ["card-ink-2", "accent-tint"],
      ["card-ink-2", "fill"],
      ["card-link", "surface"],
      ["on-accent", "accent"],
      ["appt-text", "appt"],
      ["bookable-text", "bookable"],
      ["assist-line", "assist-bg"],
      ["today-text", "today"],
      ["card-ink", "only-me"],
    ])("text %s on %s is readable (4.5:1)", (text, ground) => {
      expect(contrast(v[text], v[ground])).toBeGreaterThanOrEqual(4.5);
    });

    it("the now line stands out (3:1 on the calendar, never the appointments' color) and its time is readable", () => {
      const grid = v.cal.startsWith("#") ? v.cal : v.page; // Leopard's grid is see-through
      expect(contrast(v.now, grid)).toBeGreaterThanOrEqual(3);
      expect(v.now).not.toBe(v.appt);
      expect(contrast("#ffffff", v["now-pill"])).toBeGreaterThanOrEqual(4.5); // white time label (globals.css .sd-now-pill)
    });

    it.each(["on-page", "on-page-2", "on-page-link", "on-page-danger"])("text %s straight on the page is readable (4.5:1)", (text) => {
      expect(contrast(v[text], pageGround(v))).toBeGreaterThanOrEqual(4.5);
    });

    it("the tab bar's words are readable (4.5:1) on its glass over the plain page", () => {
      const [r, g, b, alpha] = v.glass.match(/[\d.]+/g)!.map(Number);
      const under = [1, 3, 5].map((i) => parseInt(v.page.slice(i, i + 2), 16));
      const shown = [r, g, b].map((c, i) => Math.round(c * alpha + under[i] * (1 - alpha)).toString(16).padStart(2, "0"));
      expect(contrast(v["nav-ink"], `#${shown.join("")}`)).toBeGreaterThanOrEqual(4.5);
    });

    it("the calendar's dates and hours are readable on their glass (4.5:1), the dates also with an appointment behind", () => {
      // globals.css: --sd-cal-glass is the palette's glass, at least 60% firm.
      const [r, g, b, a] = v.glass.match(/[\d.]+/g)!.map(Number);
      const over = (behind: string) => {
        const firm = Math.max(a, 0.6);
        return `#${[r, g, b].map((c, i) => Math.round(c * firm + parseInt(behind.slice(1 + 2 * i, 3 + 2 * i), 16) * (1 - firm)).toString(16).padStart(2, "0")).join("")}`;
      };
      const grid = v.cal.startsWith("#") ? v.cal : v.page; // Leopard's grid is see-through
      for (const behind of [grid, v.appt, v.bookable, v["only-me"]]) expect(contrast(v["on-page"], over(behind)), behind).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v["on-page-2"], over(grid))).toBeGreaterThanOrEqual(4.5);
    });

    it("red words on the pale red button, and Dark Leopard's tab bar over the light calendar, are readable (4.5:1)", () => {
      const globals = readFileSync("src/app/globals.css", "utf8");
      const mix = (top: string, under: string, part: number) =>
        `#${[1, 3, 5].map((i) => Math.round(parseInt(top.slice(i, i + 2), 16) * part + parseInt(under.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, "0")).join("")}`;
      const own = globals.match(new RegExp(`\\[data-palette="${id}"\\] \\{ --sd-card-danger: (#\\w{6})`))?.[1];
      const red = own ?? globals.match(/--sd-card-danger: (#\w{6})/)![1];
      const part = Number(globals.match(/--sd-danger-tint: color-mix\(in srgb, var\(--sd-card-danger\) (\d+)%/)![1]) / 100;
      expect(contrast(red, mix(red, v.surface, part))).toBeGreaterThanOrEqual(4.5);
      const firm = globals.match(new RegExp(`\\[data-palette="${id}"\\]:has\\(\\.sd-cal-screen\\) \\.sd-tabbar \\{ background: rgb\\(from var\\(--sd-glass\\) r g b / ([\\d.]+)`))?.[1];
      if (id === "darkleo") {
        const [r, g, b] = v.glass.match(/[\d.]+/g)!.map(Number);
        const bar = `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
        expect(contrast(v["nav-ink"], mix(bar, v.cal, Number(firm)))).toBeGreaterThanOrEqual(4.5);
      }
    });

    it("the calendar's three kinds differ in lightness: appointment < both free < only me", () => {
      expect(luminance(v.appt)).toBeLessThan(luminance(v.bookable));
      expect(luminance(v.bookable)).toBeLessThan(luminance(v["only-me"]));
    });
  });
});
