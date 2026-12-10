import { describe, expect, it } from "vitest";
import { defaults, ENV_OVERRIDES, loadConfig } from "./app.config";

// These tests never use specific values (like 120 or 15). They derive test
// inputs from the defaults, so changing a default never breaks a test.

describe("loadConfig", () => {
  it("accepts the defaults", () => {
    expect(() => loadConfig({})).not.toThrow();
  });

  it("applies a numeric env override", () => {
    const { gridMin, maxDurationMin } = defaults.appointment;
    // A valid new default: one grid step above the current one, capped at max.
    const wanted = Math.min(defaults.appointment.defaultDurationMin + gridMin, maxDurationMin);
    const config = loadConfig({ STUDENTAL_DEFAULT_DURATION_MIN: String(wanted) });
    expect(config.appointment.defaultDurationMin).toBe(wanted);
  });

  it("ignores empty env values", () => {
    const config = loadConfig({ STUDENTAL_GRID_MIN: "" });
    expect(config.appointment.gridMin).toBe(defaults.appointment.gridMin);
  });

  it("every env override points at a real config key", () => {
    for (const path of Object.values(ENV_OVERRIDES)) {
      let node: unknown = defaults;
      for (const key of path) node = (node as Record<string, unknown>)[key];
      expect(node, path.join(".")).not.toBeUndefined();
    }
  });

  it("rejects members.min greater than members.max", () => {
    expect(() =>
      loadConfig({ STUDENTAL_MEMBERS_MIN: String(defaults.members.max + 1) }),
    ).toThrow(/members.min/);
  });

  it("rejects a default duration that is off the grid", () => {
    const offGrid = defaults.appointment.defaultDurationMin + 1;
    expect(() => loadConfig({ STUDENTAL_DEFAULT_DURATION_MIN: String(offGrid) })).toThrow(/gridMin/);
  });

  it("rejects an unknown time zone", () => {
    expect(() => loadConfig({ STUDENTAL_TIME_ZONE: "Not/AZone" })).toThrow(/time zone/);
  });

  it("reads true/false from environment variables", () => {
    expect(loadConfig({ STUDENTAL_REQUIRE_MFA: "true" }).auth.requireMfa).toBe(true);
    expect(loadConfig({ STUDENTAL_REQUIRE_MFA: "false" }).auth.requireMfa).toBe(false);
    expect(() => loadConfig({ STUDENTAL_REQUIRE_MFA: "yes" })).toThrow();
  });

  it("rejects non-numeric values", () => {
    expect(() => loadConfig({ STUDENTAL_INVITE_EXPIRY_HOURS: "soon" })).toThrow();
  });
});
