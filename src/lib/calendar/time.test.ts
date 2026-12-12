import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { addMinutes, fromLocalParts, minutesBetween, nextGridTime, toLocalParts } from "./time";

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
