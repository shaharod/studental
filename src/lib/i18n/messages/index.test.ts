import { describe, expect, it } from "vitest";
import { isGendered } from "../resolve";
import { getMessages, rawCatalogs } from "./index";

/** Every text (and every gendered form) in a catalog, with its path. */
function texts(value: unknown, path: string, out: [string, unknown][]) {
  if (typeof value === "string" || typeof value === "function") out.push([path, value]);
  else if (isGendered(value)) for (const f of ["m", "f", "n"] as const) out.push([`${path}.${f}`, value[f]]);
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) texts(v, `${path}.${k}`, out);
  return out;
}

describe("catalog", () => {
  it("Hebrew has every English key and no empty text", () => {
    const en = texts(rawCatalogs.en, "", []).map(([p]) => p);
    const he = texts(rawCatalogs.he, "", []);
    const hePaths = new Set(he.map(([p]) => p.replace(/\.(m|f|n)$/, "")));
    for (const p of en) expect(hePaths.has(p), p).toBe(true);
    for (const [p, v] of he) if (typeof v === "string") expect(v, p).not.toBe(""); // a space is fine (a piece of a sentence around a link)
  });
  it("English never uses male/female forms", () => {
    const walk = (v: unknown): boolean =>
      isGendered(v) || (!!v && typeof v === "object" && Object.values(v).some(walk));
    expect(walk(rawCatalogs.en)).toBe(false);
  });
  it("resolves per language", () => {
    expect(getMessages("en", "f").common.save).toBe("Save");
    expect(getMessages("he", null).common.joinNames(["א", "ב", "ג"])).toBe("א, ב וג");
  });
});
