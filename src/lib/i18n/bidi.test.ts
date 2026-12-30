import { describe, expect, it } from "vitest";
import { directionRuns, ltr } from "./bidi";

describe("bidi", () => {
  it("wraps in isolate marks", () => {
    expect(ltr("P-C975")).toBe("\u2066P-C975\u2069");
  });
  it("splits a line into runs by direction", () => {
    expect(directionRuns("Alexandrina Robbins-Karev · מרגריטה-אלכסנדרה בן-שושן")).toEqual([
      { text: "Alexandrina Robbins-Karev", dir: "ltr" },
      { text: " · ", dir: "none" },
      { text: "מרגריטה-אלכסנדרה בן-שושן", dir: "rtl" },
    ]);
    expect(directionRuns("עם Alexandrina")).toEqual([
      { text: "עם", dir: "rtl" },
      { text: " ", dir: "none" },
      { text: "Alexandrina", dir: "ltr" },
    ]);
    expect(directionRuns("with Lexie")).toEqual([{ text: "with Lexie", dir: "ltr" }]);
    expect(directionRuns("")).toEqual([]);
  });
});
