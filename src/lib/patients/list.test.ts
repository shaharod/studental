import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { inFilter, matchesSearch, sortPatients, summarizeVisits, visitPill, type ListPatient } from "./list";

const { timeZone } = appConfig.calendar;
const en = { formatLocale: appConfig.i18n.formatLocale.en, timeZone };
const he = { formatLocale: appConfig.i18n.formatLocale.he, timeZone };
const NOW = "2026-12-29T10:30:00+02:00";
const visit = (day: string, from: string, to: string, title: string | null = "Filling") => ({
  start: `${day}T${from}:00+02:00`,
  end: `${day}T${to}:00+02:00`,
  title,
});
const going = visit("2026-12-29", "10:00", "11:00");
const later = visit("2027-01-04", "11:00", "12:00");
const before = visit("2026-12-14", "09:00", "10:00");
const older = visit("2025-11-02", "09:00", "10:00");
const patient = (p: Partial<ListPatient>): ListPatient => ({ patientId: "1", code: "P-7K2M", name: "", phone: "", visits: null, ...p });

describe("summarizeVisits", () => {
  it("next = the soonest not over yet (one going on counts); last = the latest that ended", () => {
    expect(summarizeVisits([later, older, going, before], NOW)).toEqual({ next: going, last: before });
    expect(summarizeVisits([], NOW)).toEqual({ next: null, last: null });
  });
});

describe("sortPatients", () => {
  it("coming visits first, soonest on top; the others stay in their order", () => {
    const list = [
      patient({ patientId: "new", visits: { next: null, last: null } }),
      patient({ patientId: "later", visits: { next: later, last: null } }),
      patient({ patientId: "past", visits: { next: null, last: before } }),
      patient({ patientId: "now", visits: { next: going, last: null } }),
    ];
    expect(sortPatients(list).map((p) => p.patientId)).toEqual(["now", "later", "new", "past"]);
  });
  it("visits not known: the order stays", () => {
    expect(sortPatients([patient({ patientId: "a" }), patient({ patientId: "b" })]).map((p) => p.patientId)).toEqual(["a", "b"]);
  });
});

describe("filter and search", () => {
  const lexie = patient({ name: "Lexie Grey", phone: "050-1112233", visits: { next: later, last: null } });
  it("each choice", () => {
    expect(inFilter(lexie, "all") && inFilter(lexie, "coming")).toBe(true);
    expect(inFilter(lexie, "noName") || inFilter(lexie, "noPhone")).toBe(false);
    expect(inFilter(patient({}), "coming")).toBe(false);
    expect(inFilter(patient({}), "noName") && inFilter(patient({}), "noPhone")).toBe(true);
  });
  it("search: name, phone or code, any case", () => {
    for (const q of ["lexie", "1112", "p-7k", "  "]) expect(matchesSearch(lexie, q)).toBe(true);
    expect(matchesSearch(lexie, "mark")).toBe(false);
  });
});

describe("visitPill", () => {
  it("English", () => {
    expect(visitPill({ next: going, last: null }, NOW, en, "Today")).toEqual({ text: "Today 10:00", coming: true });
    expect(visitPill({ next: later, last: before }, NOW, en, "Today")?.text).toBe("Mon 4 Jan 11:00");
    expect(visitPill({ next: null, last: before }, NOW, en, "Today")).toEqual({ text: "Mon 14 Dec", coming: false });
    expect(visitPill({ next: null, last: null }, NOW, en, "Today")).toBeNull();
    expect(visitPill(null, NOW, en, "Today")).toBeNull();
  });
  it("Hebrew", () => {
    expect(visitPill({ next: going, last: null }, NOW, he, "היום")?.text).toBe("היום 10:00");
    expect(visitPill({ next: null, last: before }, NOW, he, "היום")?.text).toContain("14");
  });
});
