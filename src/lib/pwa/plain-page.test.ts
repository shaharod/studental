import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { PLAIN_PAGE_COLORS } from "./plain-page";

const css = readFileSync("src/app/palettes.css", "utf8");
const block = css.slice(css.indexOf(`[data-palette="${appConfig.appearance.defaultPalette}"] {`));

describe("the no-internet pages' colors", () => {
  it.each(Object.entries(PLAIN_PAGE_COLORS))("%s is the default palette's", (name, value) => {
    expect(block.match(new RegExp(`--sd-${name}:\\s*([^;]+);`))?.[1]).toBe(value);
  });
});
