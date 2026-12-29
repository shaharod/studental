import { describe, expect, it } from "vitest";
import { hePrefix, ltr } from "./bidi";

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
