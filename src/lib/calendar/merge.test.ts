import { describe, expect, it } from "vitest";
import { mergeCalendarData, sliceCalendarData } from "./merge";
import type { Appointment, CalendarData } from "./types";

const ME = "11111111-1111-4111-8111-111111111111";
const PARTNER = "22222222-2222-4222-8222-222222222222";
const t = (day: number, h: number) => new Date(Date.UTC(2030, 0, day, h)).toISOString();

const appt = (id: string, day: number): Appointment => ({
  id, kind: "patient", ownerUserId: ME, patientId: null, patientCode: "P-AAAA", title: "Filling",
  start: t(day, 8), end: t(day, 9), participants: [{ userId: ME, role: "main" }],
});

const week1: CalendarData = {
  me: { id: ME, name: "Me" },
  partners: [{ id: PARTNER, name: "Lexie" }],
  availability: [{ userId: ME, start: t(5, 22), end: t(6, 2) }], // crosses into week 2
  shared: [],
  appointments: [appt("a1", 3), appt("cross", 5)],
};
const week2: CalendarData = {
  me: { id: ME, name: "Me" },
  partners: [{ id: PARTNER, name: "Lexie (new name)" }],
  // The same slot again, written with milliseconds.
  availability: [{ userId: ME, start: t(5, 22).replace("Z", "").replace(/\.\d+$/, "") + ".000Z", end: t(6, 2) }],
  shared: [{ userId: PARTNER, start: t(7, 8), end: t(7, 10) }],
  appointments: [appt("cross", 5), appt("a2", 8)],
};

describe("mergeCalendarData", () => {
  it("puts weeks together, keeping what both weeks returned once", () => {
    const m = mergeCalendarData(week2, week1)!;
    expect(m.appointments.map((a) => a.id).sort()).toEqual(["a1", "a2", "cross"]);
    expect(m.availability).toHaveLength(1);
    expect(m.shared).toHaveLength(1);
  });

  it("takes the people from the newest load", () => {
    expect(mergeCalendarData(week2, week1)!.partners[0].name).toBe("Lexie (new name)");
  });

  it("skips weeks not loaded yet, and is null with none", () => {
    expect(mergeCalendarData(undefined, week1)!.appointments).toHaveLength(2);
    expect(mergeCalendarData(undefined, undefined)).toBeNull();
  });
});

describe("sliceCalendarData", () => {
  const loaded = { start: t(3, 0), end: t(10, 0), data: mergeCalendarData(week1, week2)! };
  it("keeps what overlaps the shorter range", () => {
    const day = sliceCalendarData(loaded, { start: t(5, 0), end: t(6, 0) })!;
    expect(day.appointments.map((a) => a.id)).toEqual(["cross"]);
    expect(day.availability).toHaveLength(1); // the slot from 22:00 into the next day
    expect(day.partners).toEqual(loaded.data.partners);
  });
  it("is null when the loaded range doesn't cover it", () => {
    expect(sliceCalendarData(loaded, { start: t(9, 0), end: t(11, 0) })).toBeNull();
  });
});
