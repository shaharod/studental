import { describe, expect, it } from "vitest";
import { resolveMessages } from "./resolve";

const he = {
  plain: "שלום",
  save: { m: "שמור", f: "שמרי", n: "לשמור" },
  nested: { count: (n: number) => ({ m: `נבחר ${n}`, f: `נבחרה ${n}`, n: `${n} נבחרו` }) },
};
type Shape = { plain: string; save: string; nested: { count: (n: number) => string } };

describe("resolveMessages", () => {
  it("picks the form by address-as, neutral when not chosen", () => {
    expect(resolveMessages<Shape>(he, "m").save).toBe("שמור");
    expect(resolveMessages<Shape>(he, "f").save).toBe("שמרי");
    expect(resolveMessages<Shape>(he, null).save).toBe("לשמור");
    expect(resolveMessages<Shape>(he, "f").plain).toBe("שלום");
  });
  it("wraps text functions", () => {
    expect(resolveMessages<Shape>(he, "f").nested.count(2)).toBe("נבחרה 2");
    expect(resolveMessages<Shape>(he, null).nested.count(2)).toBe("2 נבחרו");
  });
});
