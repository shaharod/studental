import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import type { LocalPatient } from "./backup";
import { findLookAlikes, findSamePhone, phoneDigits, typos } from "./look-alike";

const s = appConfig.patients.lookAlike;

let n = 0;
function patient(name: string, phone = ""): LocalPatient {
  n += 1;
  return { patientId: `id-${n}`, code: `P-${n}`, name, phone, updatedAt: 0 };
}

/** A phone number with exactly `digits` digits. */
const phoneOf = (digits: number) => "0" + "5".repeat(digits - 1);

describe("phoneDigits", () => {
  it("keeps digits only and writes +972 as a leading 0", () => {
    expect(phoneDigits("050-123 4567")).toBe("0501234567");
    expect(phoneDigits("+972 50 123 4567")).toBe("0501234567");
  });
});

describe("typos", () => {
  it("counts one-letter changes", () => {
    expect(typos("grey", "grey")).toBe(0);
    expect(typos("gray", "grey")).toBe(1);
    expect(typos("lexie", "lexxie")).toBe(1);
  });
});

describe("findLookAlikes", () => {
  const lexie = patient("Lexie Grey", "050-123 4567");
  const other = patient("Jackson Avery", "052-999 8888");
  const saved = [lexie, other];

  it("finds nothing when nothing was typed", () => {
    expect(findLookAlikes({ name: "", phone: "" }, saved, s)).toEqual([]);
  });
  it("finds the same phone, written differently", () => {
    expect(findLookAlikes({ name: "", phone: "+972501234567" }, saved, s)).toEqual([{ patient: lexie, reason: "phone" }]);
  });
  it("ignores phones shorter than the minimum", () => {
    const short = patient("Short Phone", phoneOf(s.minPhoneDigits - 1));
    expect(findLookAlikes({ name: "", phone: phoneOf(s.minPhoneDigits - 1) }, [short], s)).toEqual([]);
    const long = patient("Long Phone", phoneOf(s.minPhoneDigits));
    expect(findLookAlikes({ name: "", phone: phoneOf(s.minPhoneDigits) }, [long], s)).toHaveLength(1);
  });
  it("finds the same name in any case and order", () => {
    expect(findLookAlikes({ name: "lexie GREY", phone: "" }, saved, s)[0]).toEqual({ patient: lexie, reason: "name" });
    expect(findLookAlikes({ name: "Grey, Lexie", phone: "" }, saved, s)[0]).toEqual({ patient: lexie, reason: "name" });
  });
  it("finds a name with a typo", () => {
    expect(findLookAlikes({ name: "Lexie Gray", phone: "" }, saved, s)[0]).toEqual({ patient: lexie, reason: "similarName" });
    expect(findLookAlikes({ name: "Gray Lexxie", phone: "" }, saved, s)[0]).toEqual({ patient: lexie, reason: "similarName" });
  });
  it("finds part of a name", () => {
    expect(findLookAlikes({ name: "Lexie", phone: "" }, saved, s)[0]).toEqual({ patient: lexie, reason: "similarName" });
  });
  it("ignores too-short partial words", () => {
    const tiny = "d".repeat(s.minNameLetters - 1);
    expect(findLookAlikes({ name: tiny, phone: "" }, [patient(`${tiny}x Grey`)], s)).toEqual([]);
  });
  it("does not match different names", () => {
    expect(findLookAlikes({ name: "Preston Burke", phone: "054-000 0000" }, saved, s)).toEqual([]);
  });
  it("shows two people with the same name, and the same phone first", () => {
    const lexie2 = patient("Lexie Grey", "053-222 3333");
    const found = findLookAlikes({ name: "Lexie Grey", phone: "053-2223333" }, [lexie, lexie2], s);
    expect(found.map((f) => [f.patient, f.reason])).toEqual([
      [lexie2, "phone"],
      [lexie, "name"],
    ]);
  });
  it("shows at most the configured number", () => {
    const many = Array.from({ length: s.maxShown + 2 }, () => patient("Lexie Grey"));
    expect(findLookAlikes({ name: "Lexie Grey", phone: "" }, many, s)).toHaveLength(s.maxShown);
  });
  it("works for Hebrew names", () => {
    const heb = patient("דנה כהן");
    expect(findLookAlikes({ name: "דנה כוהן", phone: "" }, [heb], s)[0]?.reason).toBe("similarName");
  });
});

describe("findSamePhone", () => {
  const lexie = patient("Lexie Grey", "050-123 4567");
  const me = patient("Me", "050-123 4567");
  it("finds identical numbers, written differently, but not myself", () => {
    expect(findSamePhone("+972 50 1234567", [lexie, me], me.patientId, s)).toEqual([lexie]);
  });
  it("ignores similar numbers", () => {
    expect(findSamePhone("050-123 4568", [lexie], me.patientId, s)).toEqual([]);
  });
  it("ignores numbers shorter than the minimum", () => {
    const short = patient("Short", phoneOf(s.minPhoneDigits - 1));
    expect(findSamePhone(phoneOf(s.minPhoneDigits - 1), [short], me.patientId, s)).toEqual([]);
  });
});
