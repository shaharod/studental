import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { addMinutes, fromLocalParts, minutesBetween, nextGridTime, shortTitle, toLocalParts } from "./time";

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

describe("shortTitle", () => {
  const locale = appConfig.i18n.formatLocale.en;
  const d = (date: string) => DateTime.fromISO(date, { zone: tz }).toISO()!;
  const now = new Date(d("2026-12-12"));
  const title = (from: string, to: string) => shortTitle(d(from), d(to), tz, locale, now);
  it("this year: just the month", () => expect(title("2026-12-06", "2026-12-13")).toBe("Dec"));
  it("this year, two months", () => expect(title("2026-11-29", "2026-12-06")).toBe("Nov–Dec"));
  it("across a new year", () => expect(title("2026-12-27", "2027-01-03")).toBe("Dec–Jan"));
  it("another year: with the year", () => {
    expect(title("2027-01-10", "2027-01-17")).toBe("Jan 2027");
    expect(title("2027-01-31", "2027-02-07")).toBe("Jan–Feb 2027");
  });
  it("a week ending on the last day of the month stays one month", () =>
    expect(title("2027-01-24", "2027-02-01")).toBe("Jan 2027"));
});
