import { describe, expect, it } from "vitest";
import { CODES_ONLY_SUFFIX, defaults, ENV_OVERRIDES, legalVersion, loadConfig } from "./app.config";

// These tests never use specific values (like 120 or 15). They derive test
// inputs from the defaults, so changing a default never breaks a test.

describe("legalVersion", () => {
  it("is another version while patient names are off, and one the database can store", () => {
    const on = legalVersion(loadConfig({ STUDENTAL_PATIENT_NAMES_ON: "true" }));
    const off = legalVersion(loadConfig({ STUDENTAL_PATIENT_NAMES_ON: "false" }));
    expect(on).toBe(defaults.legal.version);
    expect(off).toBe(on + CODES_ONLY_SUFFIX);
    expect(off.length).toBeLessThanOrEqual(20);
  });
});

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

  it("rejects a partner limit below 1", () => {
    expect(() => loadConfig({ STUDENTAL_PARTNERS_MAX: "0" })).toThrow(/partners/);
  });

  it("rejects an unknown time zone", () => {
    expect(() => loadConfig({ STUDENTAL_TIME_ZONE: "Not/AZone" })).toThrow(/time zone/);
  });

  it("reads true/false from environment variables", () => {
    expect(loadConfig({ STUDENTAL_NEW_LOGIN_EMAIL_ON: "true" }).email.newLoginOn).toBe(true);
    expect(loadConfig({ STUDENTAL_NEW_LOGIN_EMAIL_ON: "false" }).email.newLoginOn).toBe(false);
    expect(() => loadConfig({ STUDENTAL_NEW_LOGIN_EMAIL_ON: "yes" })).toThrow();
  });

  it("rejects non-numeric values", () => {
    expect(() => loadConfig({ STUDENTAL_INVITE_EXPIRY_MIN: "soon" })).toThrow();
  });
});
