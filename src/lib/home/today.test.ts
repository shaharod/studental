import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import type { Appointment, CalendarData } from "@/lib/calendar/types";
import { homeRange, itemsOfDay, localDay, myItems, nextAfterToday, weekDays } from "./today";

const { timeZone, weekStart } = appConfig.calendar;
const { nextLookaheadDays } = appConfig.home;
const ME = "11111111-1111-4111-8111-111111111111";
const PARTNER = "22222222-2222-4222-8222-222222222222";

/** A local time in the configured zone: day offset from "today" + hour. */
const at = (dayOffset: number, hour: number) =>
  DateTime.fromObject({ year: 2030, month: 1, day: 6, hour }, { zone: timeZone }).plus({ days: dayOffset }).toISO()!;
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
  availability: [],
  appointments,
});

const weekdayOf = (day: string) => DateTime.fromISO(day).weekday % 7;

describe("weekDays", () => {
  it("is seven days from the configured first day, with today in it", () => {
    for (let d = 0; d < 7; d++) {
      const days = weekDays(new Date(at(d, 0)), timeZone, weekStart);
      expect(days).toHaveLength(7);
      expect(weekdayOf(days[0])).toBe(weekStart);
      expect(days).toContain(localDay(at(d, 0), timeZone));
    }
  });
  it("has no missing or double day when the clock changes", () => {
    const { timeZone: zone } = appConfig.calendar;
    // Late March and late October: every day of both weeks must be a different date.
    for (const noon of ["2030-03-29T12:00", "2030-10-27T12:00"]) {
      const days = weekDays(DateTime.fromISO(noon, { zone }).toJSDate(), zone, weekStart);
      expect(new Set(days).size).toBe(7);
    }
  });
});

describe("homeRange", () => {
  it("runs from the week's first day to the end of the look-ahead", () => {
    const { from, to } = homeRange(NOW, timeZone, weekStart, nextLookaheadDays);
    expect(localDay(from, timeZone)).toBe(weekDays(NOW, timeZone, weekStart)[0]);
    expect(Date.parse(to)).toBe(Date.parse(at(nextLookaheadDays + 1, 0)));
  });
  it("covers the whole week even with a short look-ahead", () => {
    const { from, to } = homeRange(NOW, timeZone, weekStart, 0);
    expect(DateTime.fromISO(to).diff(DateTime.fromISO(from), "days").days).toBeGreaterThanOrEqual(7);
  });
});

describe("appointments of a day", () => {
  const today = localDay(NOW, timeZone);
  it("lists a day's appointments in time order, with my role and my partner", () => {
    const items = myItems(data([appt("b", 0, 14), appt("a", 0, 9), appt("later", 2, 9)]));
    expect(itemsOfDay(items, today, timeZone).map((a) => a.id)).toEqual(["a", "b"]);
    expect(items[0]).toMatchObject({ myRole: "main", myPatient: true, partnerName: "Partner" });
    expect(itemsOfDay(items, localDay(at(2, 0), timeZone), timeZone).map((a) => a.id)).toEqual(["later"]);
  });
  it("marks appointments I assist as not my patient", () => {
    const assisting = appt("x", 0, 9, {
      ownerUserId: PARTNER,
      participants: [{ userId: PARTNER, role: "main" }, { userId: ME, role: "assistant" }],
    });
    expect(myItems(data([assisting]))[0]).toMatchObject({ myRole: "assistant", myPatient: false });
  });
  it("leaves out my partner's own appointments", () => {
    const partners = appt("x", 0, 9, { ownerUserId: PARTNER, participants: [{ userId: PARTNER, role: "main" }] });
    expect(myItems(data([partners]))).toEqual([]);
  });
});

describe("nextAfterToday", () => {
  it("is the first one after today, never an earlier or today's one", () => {
    const items = myItems(data([appt("yesterday", -1, 9), appt("tonight", 0, 20), appt("later", 3, 9), appt("sooner", 1, 9)]));
    expect(nextAfterToday(items, NOW, timeZone)?.id).toBe("sooner");
    expect(nextAfterToday(myItems(data([appt("yesterday", -1, 9)])), NOW, timeZone)).toBeNull();
  });
});
