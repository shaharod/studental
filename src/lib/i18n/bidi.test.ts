import { expect, it } from "vitest";
import { ltr } from "./bidi";

it("wraps in isolate marks", () => {
  expect(ltr("P-C975")).toBe("\u2066P-C975\u2069");
});
