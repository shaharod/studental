import { describe, expect, it } from "vitest";
import { englishPlural } from "./plural";

describe("englishPlural", () => {
  it("adds s, es or ies", () => {
    expect(englishPlural(2, "Composite")).toBe("Composites");
    expect(englishPlural(3, "Surgery")).toBe("Surgeries");
    expect(englishPlural(3, "X-ray")).toBe("X-rays");
    expect(englishPlural(2, "Crown finish")).toBe("Crown finishes");
  });
  it("leaves one, plurals, other scripts and odd endings alone", () => {
    expect(englishPlural(1, "Composite")).toBe("Composite");
    expect(englishPlural(2, "Veneers")).toBe("Veneers");
    expect(englishPlural(2, "סתימה")).toBe("סתימה");
    expect(englishPlural(2, "Crown (molar)")).toBe("Crown (molar)");
  });
});
