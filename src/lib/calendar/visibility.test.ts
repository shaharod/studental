import { describe, expect, it } from "vitest";
import { getMessages } from "@/lib/i18n/messages";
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

  it("labels who sees each slot (nothing without partners)", () => {
    expect(visibilityLabel(null, [lexie, owen])).toBe("Visible to: Everyone");
    expect(visibilityLabel(null, [])).toBeNull();
    expect(visibilityLabel([], [])).toBeNull();
    expect(visibilityLabel([], [lexie])).toBe("Visible to: Only me");
    expect(visibilityLabel(["d"], [lexie, owen])).toBe("Visible to: Lexie");
    expect(visibilityLabel(["n", "d"], [lexie, owen])).toBe("Visible to: Lexie, Owen");
    expect(visibilityLabel(["gone"], [lexie])).toBe("Visible to: Only me");
  });

  it("saves all as null, else the ticked partners sorted", () => {
    expect(visibilityChoice(true, ["d"])).toBeNull();
    expect(visibilityChoice(false, ["n", "d", "n"])).toEqual(["d", "n"]);
    expect(visibilityChoice(false, [])).toEqual([]);
  });
});

describe("visibilityLabel in Hebrew", () => {
  const he = getMessages("he", null).calendar;
  const lexie = { id: "l", name: "Lexie" };
  it("uses the Hebrew words", () => {
    expect(visibilityLabel(null, [lexie], he)).toBe("גלוי ל: כולם");
    expect(visibilityLabel([], [lexie], he)).toBe("גלוי ל: רק לי");
  });
});
