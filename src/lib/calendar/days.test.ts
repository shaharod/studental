import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { hiddenDays, weekAround } from "./days";

const { timeZone, workingDays, weekStart } = appConfig.calendar;
const daysOff = [0, 1, 2, 3, 4, 5, 6].filter((d) => !workingDays.includes(d));

/** An ISO time at noon (in the zone) on the next date with this weekday, in 2030. */
function on(weekday: number, hour = 12): string {
  const base = new Date(Date.UTC(2030, 0, 6)); // a Sunday
  base.setUTCDate(base.getUTCDate() + weekday);
  const date = base.toISOString().slice(0, 10);
  return new Date(`${date}T${String(hour).padStart(2, "0")}:00:00+02:00`).toISOString();
}
const aWorkingDay = workingDays[0];

describe("hiddenDays", () => {
  it("hides the days off when nothing is on them", () => {
    expect(hiddenDays(workingDays, [], timeZone, on(aWorkingDay))).toEqual(daysOff);
  });

  it("shows a day off that has something on it", () => {
    if (daysOff.length === 0) return;
    const off = daysOff[0];
    const hidden = hiddenDays(workingDays, [{ start: on(off, 9), end: on(off, 10) }], timeZone, on(aWorkingDay));
    expect(hidden).not.toContain(off);
    expect(hidden).toEqual(daysOff.filter((d) => d !== off));
  });

  it("never hides today, when today is in the week shown", () => {
    if (daysOff.length === 0) return;
    expect(hiddenDays(workingDays, [], timeZone, on(daysOff[0]))).not.toContain(daysOff[0]);
    expect(hiddenDays(workingDays, [], timeZone, null)).toEqual(daysOff); // another week
  });
});

describe("weekAround", () => {
  it("covers the whole week, from the first day of the week", () => {
    const w = weekAround(on(3), timeZone, weekStart);
    expect((Date.parse(w.end) - Date.parse(w.start)) / 3_600_000).toBe(7 * 24);
    expect(Date.parse(w.start)).toBeLessThanOrEqual(Date.parse(on(3)));
    expect(Date.parse(w.end)).toBeGreaterThan(Date.parse(on(3)));
  });
});
