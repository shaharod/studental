import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { updatedLabel } from "./updated-label";

const zone = appConfig.calendar.timeZone;
const at = (iso: string) => DateTime.fromISO(iso, { zone }).toMillis();
const now = at("2026-12-16T15:00");

describe("offline bar time", () => {
  it("today: the time only", () => expect(updatedLabel(at("2026-12-16T10:32"), now, zone)).toBe("10:32"));
  it("this week: the day and time", () => expect(updatedLabel(at("2026-12-14T09:05"), now, zone)).toBe("Mon 09:05"));
  it("older: the date", () => expect(updatedLabel(at("2026-12-03T10:32"), now, zone)).toBe("3 Dec, 10:32"));
  it("another year: with the year", () => expect(updatedLabel(at("2025-12-03T10:32"), now, zone)).toBe("3 Dec 2025, 10:32"));
  it("uses the app's time zone, not the device's", () =>
    expect(updatedLabel(DateTime.fromISO("2026-12-16T08:32Z").toMillis(), now, zone)).toBe("10:32"));
});
