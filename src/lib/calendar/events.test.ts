import { describe, expect, it } from "vitest";
import { buildEvents, initials, NO_TITLE } from "./events";
import type { CalendarData } from "./types";

const ME = "11111111-1111-4111-8111-111111111111";
const PARTNER = "22222222-2222-4222-8222-222222222222";
const PATIENT = "33333333-3333-4333-8333-333333333333";
const t = (h: number) => new Date(Date.UTC(2030, 0, 6, h)).toISOString();

const data: CalendarData = {
  me: { id: ME, name: "Me" },
  partner: { id: PARTNER, name: "Partner" },
  availability: [
    { userId: ME, start: t(6), end: t(10) },
    { userId: PARTNER, start: t(8), end: t(12) },
  ],
  appointments: [
    {
      id: "a1", kind: "patient", ownerUserId: ME, patientId: PATIENT, patientCode: "P-AAAA", title: "Root canal",
      start: t(8), end: t(9), participants: [{ userId: ME, role: "main" }, { userId: PARTNER, role: "assistant" }],
    },
    {
      id: "a2", kind: "personal", ownerUserId: PARTNER, patientId: null, patientCode: null, title: null,
      start: t(11), end: t(12), participants: [{ userId: PARTNER, role: "main" }],
    },
  ],
};

describe("buildEvents", () => {
  it("shows the procedure and who's in it, never the patient", () => {
    const block = buildEvents(data).find((e) => e.id === "a1");
    expect(block?.title).toBe("Root canal");
    expect(block?.extendedProps?.subtitle).toBe("M + P");
    expect(JSON.stringify(block)).not.toContain("P-AAAA");
  });

  it("lets only the owner drag an appointment", () => {
    expect(buildEvents(data).find((e) => e.id === "a1")?.editable).toBe(true);
    const partnersPatient = { ...data, appointments: [{ ...data.appointments[0], ownerUserId: PARTNER }] };
    expect(buildEvents(partnersPatient).find((e) => e.id === "a1")?.editable).toBe(false);
  });

  it("gives old appointments without a title a plain label", () => {
    const old = { ...data, appointments: [{ ...data.appointments[0], title: null }] };
    expect(buildEvents(old).find((e) => e.id === "a1")?.title).toBe(NO_TITLE);
  });

  it("hides the partner's personal event too", () => {
    expect(buildEvents(data).find((x) => x.id === "a2")).toBeUndefined();
  });

  it("hides my partner's own appointment (I'm not in it) completely; that time isn't their free time", () => {
    const theirs = {
      ...data,
      appointments: [{ ...data.appointments[0], ownerUserId: PARTNER, participants: [{ userId: PARTNER, role: "main" as const }] }],
    };
    const events = buildEvents(theirs);
    expect(events.find((x) => x.id === "a1")).toBeUndefined();
    // Partner free 8–12, busy 8–9: their free time starts at 9.
    const partnerFree = events.filter((e) => e.classNames.includes("sd-free-partner") || e.classNames.includes("sd-free-both"));
    expect(Math.min(...partnerFree.map((e) => Date.parse(e.start)))).toBe(Date.parse(t(9)));
  });

  it("labels my partner's free time in words", () => {
    const partnerOnly = buildEvents(data).filter((e) => e.classNames.includes("sd-free-partner"));
    expect(partnerOnly.length).toBeGreaterThan(0);
    for (const e of partnerOnly) expect(e.title).toBe("Partner is free");
  });

  it("colors free time: both free only where nobody is booked", () => {
    const bg = buildEvents(data).filter((e) => e.display === "background");
    const both = bg.filter((e) => e.classNames.includes("sd-free-both"));
    expect(both).toEqual([{ start: t(9), end: t(10), display: "background", classNames: ["sd-free-both"] }]);
  });
});

describe("initials", () => {
  it("takes the first letter of each word", () => {
    expect(initials("addison forbes  montgomery")).toBe("AFM");
  });
});
