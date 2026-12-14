import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import type { Appointment, CalendarData } from "@/lib/calendar/types";
import { homeRange, nowLineIndex, splitToday } from "./today";

const { timeZone } = appConfig.calendar;
const { nextLookaheadDays } = appConfig.home;
const ME = "11111111-1111-4111-8111-111111111111";
const PARTNER = "22222222-2222-4222-8222-222222222222";

/** A local time in the configured zone: day offset from "today" + hour. */
const at = (dayOffset: number, hour: number) =>
  DateTime.fromObject({ year: 2030, month: 1, day: 6 + dayOffset, hour }, { zone: timeZone }).toISO()!;
const NOW = new Date(at(0, 11));

function appt(id: string, dayOffset: number, hour: number, extra: Partial<Appointment> = {}): Appointment {
  return {
    id, kind: "patient", ownerUserId: ME, patientId: `p-${id}`, patientCode: `P-${id}`, title: "Filling",
    start: at(dayOffset, hour), end: at(dayOffset, hour + 1),
    participants: [{ userId: ME, role: "main" }, { userId: PARTNER, role: "assistant" }],
    ...extra,
  };
}
const data = (appointments: Appointment[]): CalendarData => ({
  me: { id: ME, name: "Me" },
  partners: [{ id: PARTNER, name: "Partner" }],
  partner: { id: PARTNER, name: "Partner" },
  availability: [],
  appointments,
});

describe("homeRange", () => {
  it("runs from local midnight today to the end of the look-ahead", () => {
    const { from, to } = homeRange(NOW, timeZone, nextLookaheadDays);
    expect(from).toBe(DateTime.fromISO(at(0, 0), { zone: timeZone }).toISO());
    expect(DateTime.fromISO(to).diff(DateTime.fromISO(from), "days").days).toBe(nextLookaheadDays + 1);
  });
});

describe("splitToday", () => {
  it("lists today's appointments in time order, with my role and my partner", () => {
    const { today, next } = splitToday(data([appt("b", 0, 14), appt("a", 0, 9), appt("later", 2, 9)]), NOW, timeZone);
    expect(today.map((a) => a.id)).toEqual(["a", "b"]);
    expect(today[0]).toMatchObject({ myRole: "main", myPatient: true, partnerName: "Partner" });
    expect(next).toBeNull(); // only shown when today is empty
  });

  it("shows the next appointment when today is empty", () => {
    const { today, next } = splitToday(data([appt("later", 3, 9), appt("sooner", 1, 9)]), NOW, timeZone);
    expect(today).toEqual([]);
    expect(next?.id).toBe("sooner");
  });

  it("marks appointments I assist as not my patient", () => {
    const assisting = appt("x", 0, 9, {
      ownerUserId: PARTNER,
      participants: [{ userId: PARTNER, role: "main" }, { userId: ME, role: "assistant" }],
    });
    expect(splitToday(data([assisting]), NOW, timeZone).today[0]).toMatchObject({ myRole: "assistant", myPatient: false });
  });

  it("leaves out my partner's own appointments", () => {
    const partners = appt("x", 0, 9, { ownerUserId: PARTNER, participants: [{ userId: PARTNER, role: "main" }] });
    expect(splitToday(data([partners]), NOW, timeZone)).toEqual({ today: [], next: null });
  });
});

describe("nowLineIndex", () => {
  const items = splitToday(data([appt("a", 0, 9), appt("b", 0, 13), appt("c", 0, 15)]), NOW, timeZone).today;
  it("goes before the first appointment that hasn't started", () => {
    expect(nowLineIndex(items, NOW)).toBe(1);
  });
  it("is left out before the first appointment, and goes last after them all", () => {
    expect(nowLineIndex(items, new Date(at(0, 8)))).toBeNull();
    expect(nowLineIndex(items, new Date(at(0, 18)))).toBe(3);
  });
});
