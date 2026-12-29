import { describe, expect, it } from "vitest";
import { hePrefix, ltr, ltrCode } from "./bidi";

it("wraps in isolate marks", () => {
  expect(ltr("P-C975")).toBe("\u2066P-C975\u2069");
});

describe("hePrefix", () => {
  it("joins straight onto a Hebrew word", () => {
    expect(hePrefix("ל", "כריסטינה")).toBe("לכריסטינה");
  });
  it("puts a hyphen before Latin letters and digits", () => {
    expect(hePrefix("ל", "Cristina")).toBe("ל-Cristina");
    expect(hePrefix("ב", "12:00")).toBe("ב-12:00");
  });
});

it("keeps a patient code on one line", () => {
  expect(ltrCode("P-5WGK")).toBe("⁦P‑5WGK⁩");
});
