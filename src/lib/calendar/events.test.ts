import { describe, expect, it } from "vitest";
import { buildEvents } from "./events";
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
      id: "a1", kind: "patient", ownerUserId: ME, patientId: PATIENT, patientCode: "P-AAAA",
      start: t(8), end: t(9), participants: [{ userId: ME, role: "main" }, { userId: PARTNER, role: "assistant" }],
    },
    {
      id: "a2", kind: "personal", ownerUserId: PARTNER, patientId: null, patientCode: null,
      start: t(11), end: t(12), participants: [{ userId: PARTNER, role: "main" }],
    },
  ],
};

describe("buildEvents", () => {
  it("shows the local name for my patient, the code otherwise", () => {
    const withName = buildEvents(data, new Map([[PATIENT, "Lexie"]]));
    expect(withName.find((e) => e.id === "a1")?.title).toBe("Lexie");
    const noName = buildEvents(data, new Map());
    expect(noName.find((e) => e.id === "a1")?.title).toBe("P-AAAA");
  });

  it("shows the partner's personal event as busy, not editable by me", () => {
    const e = buildEvents(data, new Map()).find((x) => x.id === "a2")!;
    expect(e.title).toBe("Busy");
    expect(e.editable).toBe(false);
  });

  it("never shows a name for a patient that isn't mine", () => {
    const partnersPatient = { ...data, appointments: [{ ...data.appointments[0], ownerUserId: PARTNER }] };
    expect(buildEvents(partnersPatient, new Map([[PATIENT, "Lexie"]])).find((e) => e.id === "a1")?.title).toBe("P-AAAA");
  });

  it("colors free time: both free only where nobody is booked", () => {
    const bg = buildEvents(data, new Map()).filter((e) => e.display === "background");
    const both = bg.filter((e) => e.classNames.includes("sd-free-both"));
    expect(both).toEqual([{ start: t(9), end: t(10), display: "background", classNames: ["sd-free-both"] }]);
  });
});
