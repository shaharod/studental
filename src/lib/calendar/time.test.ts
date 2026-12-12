import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { addMinutes, formatDay, formatDuration, formatVisit, fromLocalParts, minutesBetween, nextGridTime, toLocalParts } from "./time";

const tz = appConfig.calendar.timeZone;
const grid = appConfig.appointment.gridMin;

describe("calendar time helpers", () => {
  it("local parts round-trip in the configured zone", () => {
    const iso = fromLocalParts("2030-07-01", "09:00", tz)!;
    expect(toLocalParts(iso, tz)).toEqual({ date: "2030-07-01", time: "09:00" });
    // Same local time in winter and summer gives the right exact times (daylight saving).
    const winter = fromLocalParts("2030-01-01", "09:00", tz)!;
    expect(toLocalParts(winter, tz).time).toBe("09:00");
  });
  it("rejects invalid input", () => {
    expect(fromLocalParts("not-a-date", "09:00", tz)).toBeNull();
  });
  it("adds minutes", () => {
    const start = fromLocalParts("2030-01-01", "09:00", tz)!;
    expect(minutesBetween(start, addMinutes(start, appConfig.appointment.defaultDurationMin))).toBe(
      appConfig.appointment.defaultDurationMin,
    );
  });
  it("rounds up to the next grid time", () => {
    const start = fromLocalParts("2030-01-01", "09:00", tz)!;
    const oneMinuteLater = new Date(new Date(start).getTime() + 60_000);
    const next = nextGridTime(oneMinuteLater, tz, grid);
    expect(minutesBetween(start, next)).toBe(grid);
    expect(nextGridTime(new Date(start), tz, grid)).toBe(start);
  });
});

describe("formatVisit", () => {
  const locale = appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale];
  const start = fromLocalParts("2030-07-01", "09:00", tz)!;
  const end = addMinutes(start, grid * 4);
  it("leaves the year out in the current year, and adds it otherwise", () => {
    const sameYear = formatVisit(start, end, fromLocalParts("2030-01-01", "12:00", tz)!, tz, locale);
    const otherYear = formatVisit(start, end, fromLocalParts("2031-01-01", "12:00", tz)!, tz, locale);
    expect(sameYear).not.toContain("2030");
    expect(otherYear).toContain("2030");
    expect(otherYear.replace(" 2030", "")).toBe(sameYear);
  });
});

describe("formatDuration", () => {
  it("writes hours and minutes short", () => {
    expect(formatDuration(grid)).toBe(`${grid} min`);
    expect(formatDuration(60)).toBe("1 h");
    expect(formatDuration(60 + grid)).toBe(`1 h ${grid} min`);
  });
});

describe("formatDay", () => {
  const locale = appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale];
  it("adds the year only for another year", () => {
    const day = fromLocalParts("2030-07-01", "09:00", tz)!;
    expect(formatDay(day, fromLocalParts("2030-02-01", "09:00", tz)!, tz, locale)).not.toContain("2030");
    expect(formatDay(day, fromLocalParts("2031-02-01", "09:00", tz)!, tz, locale)).toContain("2030");
  });
});
