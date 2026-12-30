import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { dayPart, hourIn, initials } from "./greeting";

const h = appConfig.calendar.greetingHours;

describe("dayPart", () => {
  it("follows the configured hours", () => {
    expect(dayPart(h.morning, h)).toBe("morning");
    expect(dayPart(h.afternoon, h)).toBe("afternoon");
    expect(dayPart(h.evening, h)).toBe("evening");
    expect(dayPart(h.night, h)).toBe("night");
  });
  it("is night just before morning", () => {
    expect(dayPart((h.morning + 23) % 24, h)).toBe("night");
  });
});

describe("names", () => {
  it("makes initials from the first and last word", () => {
    expect(initials("Meredith Grey")).toBe("MG");
    expect(initials("Addison Forbes Montgomery")).toBe("AM");
    expect(initials("cher")).toBe("C");
    expect(initials("   ")).toBe("");
    expect(initials(undefined)).toBe("");
  });
});

describe("hourIn", () => {
  it("is the hour on the clock of that time zone", () => {
    const midnightUtc = new Date("2026-12-29T00:30:00Z");
    expect(hourIn(midnightUtc, "UTC")).toBe(0);
    expect(hourIn(midnightUtc, "Asia/Jerusalem")).toBe(2);
  });
});
