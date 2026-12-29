import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { addMinutes, fromLocalParts } from "@/lib/calendar/time";
import { firstName, formatHours, groupByDay, looksLikeToken } from "./format";

const tz = appConfig.calendar.timeZone;
const locale = appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale];

describe("firstName", () => {
  it("takes the first word", () => {
    expect(firstName("Meredith Grey")).toBe("Meredith");
    expect(firstName("  Meredith  ")).toBe("Meredith");
  });
});

describe("groupByDay", () => {
  const len = appConfig.appointment.defaultDurationMin;
  const at = (date: string, time: string) => {
    const start = fromLocalParts(date, time, tz)!;
    return { start, end: addMinutes(start, len) };
  };
  const now = fromLocalParts("2030-01-01", "12:00", tz)!;

  it("groups by local day, soonest first", () => {
    const days = groupByDay([at("2030-01-08", "09:00"), at("2030-01-06", "13:00"), at("2030-01-06", "08:00")], now, tz, locale);
    expect(days.map((d) => d.date)).toEqual(["2030-01-06", "2030-01-08"]);
    expect(days[0].windows.map((w) => formatHours(w, tz))).toEqual([formatHours(at("2030-01-06", "08:00"), tz), formatHours(at("2030-01-06", "13:00"), tz)]);
    expect(days[0].label).toBe("Sun 6 Jan");
  });

  it("uses the configured zone, not UTC (an early-morning window stays on its day)", () => {
    const days = groupByDay([at("2030-01-06", "00:30")], now, tz, locale);
    expect(days[0].date).toBe("2030-01-06");
  });

  it("adds the year for another year, but only in the full label (never on the day's button)", () => {
    const [day] = groupByDay([at("2031-01-06", "09:00")], now, tz, locale);
    expect(day.label).toBe("Mon 6 Jan 2031");
    expect([day.weekday, day.dayOfMonth, day.month]).toEqual(["Mon", "6", "Jan"]);
  });
});

describe("looksLikeToken", () => {
  const bytes = appConfig.booking.tokenBytes;
  it("accepts URL-safe codes of a sensible length", () => {
    expect(looksLikeToken("a".repeat(Math.ceil((bytes * 4) / 3)), bytes)).toBe(true);
    expect(looksLikeToken("aB-_09".repeat(2), bytes)).toBe(true);
  });
  it("refuses anything else", () => {
    expect(looksLikeToken("", bytes)).toBe(false);
    expect(looksLikeToken("a".repeat(bytes * 2 + 1), bytes)).toBe(false);
    expect(looksLikeToken("abc/def", bytes)).toBe(false);
    expect(looksLikeToken("abc%20", bytes)).toBe(false);
    expect(looksLikeToken(42, bytes)).toBe(false);
  });
});
