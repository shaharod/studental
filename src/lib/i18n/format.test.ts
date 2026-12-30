import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { appConfig } from "@/config/app.config";
import {
  formatAs,
  formatDate,
  formatDay,
  formatDayTime,
  formatRange,
  formatTime,
  formatTimeRange,
  formatVisit,
  isRtlFormat,
  weekdayName,
} from "./format";

const timeZone = appConfig.calendar.timeZone;
const en = { formatLocale: appConfig.i18n.formatLocale.en, timeZone };
const he = { formatLocale: appConfig.i18n.formatLocale.he, timeZone };
const at = (local: string) => DateTime.fromISO(local, { zone: timeZone }).toISO()!;
const LRI = "\u2066";
const PDI = "\u2069";

describe("English keeps the app's old patterns", () => {
  it("day, day with year, long day, full day", () => {
    expect(formatAs("day", at("2026-12-10T09:00"), en)).toBe("Thu 10 Dec");
    expect(formatAs("dayYear", at("2026-12-10T09:00"), en)).toBe("Thu 10 Dec 2026");
    expect(formatAs("dayLong", at("2026-12-10T09:00"), en)).toBe("Thursday 10 Dec");
    expect(formatAs("fullDay", at("2026-12-10T09:00"), en)).toBe("Thursday, 10 December");
  });
  it("visit: no year this year, the year otherwise; no marks", () => {
    expect(formatVisit(at("2026-12-10T09:00"), at("2026-12-10T11:00"), at("2026-12-01T08:00"), en)).toBe("Thu 10 Dec, 09:00–11:00");
    expect(formatVisit(at("2026-12-10T09:00"), at("2026-12-10T11:00"), at("2027-01-01T08:00"), en)).toBe("Thu 10 Dec 2026, 09:00–11:00");
  });
  it("day + time", () => expect(formatDayTime(at("2027-01-07T09:00"), at("2027-01-01T08:00"), en)).toBe("Thu 7 Jan, 09:00"));
  it("weekday names, Sunday first", () => {
    expect(weekdayName(0, en.formatLocale)).toBe("Sun");
    expect(weekdayName(6, en.formatLocale, "long")).toBe("Saturday");
  });
  it("a plain date doesn't shift with the zone", () => expect(formatDate("dayMonth", "2026-12-10", en.formatLocale)).toBe("10 Dec"));
});

describe("Hebrew", () => {
  it("day and month with Hebrew words", () => {
    expect(formatAs("day", at("2026-12-10T09:00"), he)).toBe("יום ה׳, 10 בדצמ׳");
    expect(weekdayName(0, he.formatLocale)).toBe("יום א׳");
  });
  it("a time range keeps its order inside Hebrew text (left-to-right marks)", () => {
    expect(formatRange(at("2026-12-10T09:00"), at("2026-12-10T11:00"), he)).toBe(`יום ה׳, 10 בדצמ׳, ${LRI}09:00–11:00${PDI}`);
    expect(formatTimeRange("22:00", "24:00", he.formatLocale)).toBe(`${LRI}22:00–24:00${PDI}`);
  });
  it("the year when it isn't this year", () => expect(formatDay(at("2026-12-10T09:00"), at("2027-02-01T09:00"), he)).toContain("2026"));
  it("times are 24-hour in every language", () => expect(formatTime(at("2026-12-10T15:05"), he)).toBe("15:05"));
});

describe("time zone", () => {
  it("uses the app's zone, not the device's", () => {
    // 23:30 UTC on 9 Dec is already 10 Dec in Jerusalem.
    expect(formatAs("day", "2026-12-09T23:30:00Z", en)).toBe("Thu 10 Dec");
  });
});

it("right-to-left languages", () => {
  expect(isRtlFormat(he.formatLocale)).toBe(true);
  expect(isRtlFormat(en.formatLocale)).toBe(false);
});
