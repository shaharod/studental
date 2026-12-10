import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { friendlyError } from "./errors";

const limits = appConfig.appointment;

describe("friendlyError", () => {
  it("explains a double booking", () => {
    expect(friendlyError({ code: "23P01", message: "conflicting key value" }, limits)).toMatch(/overlaps/);
  });
  it("names who isn't free", () => {
    const text = friendlyError({ code: "23514", message: "not available at that time: Bob" }, limits);
    expect(text).toMatch(/^Bob is not marked as free/);
  });
  it("explains removing free time under an appointment", () => {
    expect(friendlyError({ code: "23514", message: "you have an appointment in that time" }, limits)).toMatch(/Move or cancel/);
  });
  it("uses the configured grid and lengths", () => {
    expect(friendlyError({ code: "22023", message: "times must be on the 15 minute grid" }, limits)).toContain(
      `${limits.gridMin}-minute`,
    );
    const text = friendlyError({ code: "22023", message: "appointment length must be between" }, limits);
    expect(text).toContain(String(limits.minDurationMin));
    expect(text).toContain(String(limits.maxDurationMin));
  });
  it("never echoes an unknown database message", () => {
    expect(friendlyError({ code: "XX000", message: "internal detail" }, limits)).not.toContain("internal detail");
  });
});
