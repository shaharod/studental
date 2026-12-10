import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { greetingFor } from "./greeting";

const h = appConfig.calendar.greetingHours;

describe("greetingFor", () => {
  it("follows the configured hours", () => {
    expect(greetingFor(h.morning, h)).toBe("Good morning");
    expect(greetingFor(h.afternoon, h)).toBe("Good afternoon");
    expect(greetingFor(h.evening, h)).toBe("Good evening");
    expect(greetingFor(h.night, h)).toBe("Good night");
  });
  it("is night just before morning", () => {
    expect(greetingFor((h.morning + 23) % 24, h)).toBe("Good night");
  });
});
