import { describe, expect, it } from "vitest";
import { sameVisibility, visibilityChoice, visibilityLabel, visibleToPartner } from "./visibility";

const lexie = { id: "d", name: "Lexie" };
const owen = { id: "n", name: "Owen" };

describe("visibility", () => {
  it("compares choices: null only equals null; lists as sets", () => {
    expect(sameVisibility(null, undefined)).toBe(true);
    expect(sameVisibility(null, [])).toBe(false);
    expect(sameVisibility(["d", "n"], ["n", "d"])).toBe(true);
    expect(sameVisibility(["d"], ["d", "n"])).toBe(false);
  });

  it("a partner sees the default and lists that name them", () => {
    expect(visibleToPartner(null, "d")).toBe(true);
    expect(visibleToPartner(["d"], "d")).toBe(true);
    expect(visibleToPartner(["n"], "d")).toBe(false);
    expect(visibleToPartner([], "d")).toBe(false);
  });

  it("labels only slots not visible to all partners", () => {
    expect(visibilityLabel(null, [lexie, owen])).toBeNull();
    expect(visibilityLabel([], [])).toBeNull();
    expect(visibilityLabel([], [lexie])).toBe("Only me");
    expect(visibilityLabel(["d"], [lexie, owen])).toBe("Only Lexie");
    expect(visibilityLabel(["n", "d"], [lexie, owen])).toBe("Only Lexie, Owen");
    expect(visibilityLabel(["gone"], [lexie])).toBe("Only me");
  });

  it("saves all as null, else the ticked partners sorted", () => {
    expect(visibilityChoice(true, ["d"])).toBeNull();
    expect(visibilityChoice(false, ["n", "d", "n"])).toEqual(["d", "n"]);
    expect(visibilityChoice(false, [])).toEqual([]);
  });
});
