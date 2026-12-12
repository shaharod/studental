import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { copyPlan, shiftDays, weekOf } from "./copy-week";

const { timeZone, weekStart } = appConfig.calendar;
const at = (date: string, time: string) => new Date(`${date}T${time}:00+02:00`).toISOString(); // winter time
const ms = (iso: string) => Date.parse(iso);

describe("weekOf", () => {
  it("covers 7 days, starting on the first day of the week", () => {
    const w = weekOf(at("2030-01-09", "12:00"), timeZone, weekStart);
    expect((ms(w.end) - ms(w.start)) / 3_600_000).toBe(7 * 24);
    expect(ms(w.start)).toBeLessThanOrEqual(ms(at("2030-01-09", "12:00")));
    expect(ms(w.end)).toBeGreaterThan(ms(at("2030-01-09", "12:00")));
  });
});

describe("shiftDays", () => {
  it("keeps the local clock time across a summer-time change", () => {
    // Israel moves the clocks forward in late March: 09:00 stays 09:00 a week later.
    const before = DateTime.fromISO("2030-03-24T09:00", { zone: timeZone }).toISO()!;
    const after = DateTime.fromISO(shiftDays(before, timeZone, 7), { zone: timeZone });
    expect(after.toFormat("yyyy-MM-dd HH:mm")).toBe("2030-03-31 09:00");
    expect(after.offset).not.toBe(DateTime.fromISO(before, { zone: timeZone }).offset); // the offset did change
  });
});

describe("copyPlan", () => {
  const lastWeek = [
    { start: at("2030-01-06", "09:00"), end: at("2030-01-06", "12:00") },
    { start: at("2030-01-07", "13:00"), end: at("2030-01-07", "15:00") },
  ];

  it("moves each block one week ahead", () => {
    expect(copyPlan(lastWeek, [], 0, timeZone).map((b) => [ms(b.start), ms(b.end)])).toEqual([
      [ms(at("2030-01-13", "09:00")), ms(at("2030-01-13", "12:00"))],
      [ms(at("2030-01-14", "13:00")), ms(at("2030-01-14", "15:00"))],
    ]);
  });

  it("leaves out what would already be over", () => {
    const plan = copyPlan(lastWeek, [], ms(at("2030-01-13", "12:00")), timeZone);
    expect(plan).toHaveLength(1);
  });

  it("leaves out blocks I'm already free for this week", () => {
    const mine = [{ start: ms(at("2030-01-13", "08:00")), end: ms(at("2030-01-13", "12:00")) }];
    expect(copyPlan(lastWeek, mine, 0, timeZone)).toHaveLength(1);
  });
});
