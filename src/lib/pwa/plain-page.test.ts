import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLAIN_PAGE_COLORS } from "./plain-page";

// globals.css sets each color twice: first light, then (in the dark media query) dark.
const css = readFileSync("src/app/globals.css", "utf8");
const valuesOf = (name: string) => [...css.matchAll(new RegExp(`--sd-${name}:\\s*([^;]+);`, "g"))].map((m) => m[1].trim());

describe("the no-internet pages' colors", () => {
  it.each(Object.entries(PLAIN_PAGE_COLORS.light))("light %s is the app's", (name, value) => {
    expect(valuesOf(name)[0]).toBe(value);
  });
  it.each(Object.entries(PLAIN_PAGE_COLORS.dark))("dark %s is the app's", (name, value) => {
    expect(valuesOf(name)[1]).toBe(value);
  });
});
