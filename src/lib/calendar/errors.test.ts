import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { friendlyError } from "./errors";
import { getMessages } from "@/lib/i18n/messages";

const limits = appConfig.appointment;

describe("friendlyError", () => {
  it("explains a double booking", () => {
    expect(friendlyError({ code: "23P01", message: "conflicting key value" }, limits)).toMatch(/overlaps/);
  });
  it("names who isn't free, and says 'you' for me", () => {
    const bob = friendlyError({ code: "23514", message: "not available at that time: Bob" }, limits, "Alice");
    expect(bob).toMatch(/^Bob has no open slot/);
    const me = friendlyError({ code: "23514", message: "not available at that time: Alice" }, limits, "Alice");
    expect(me).toMatch(/^You have no open slot/);
    const both = friendlyError({ code: "23514", message: "not available at that time: Alice, Bob" }, limits, "Alice");
    expect(both).toMatch(/^You and Bob have no open slot/);
  });
  it("explains removing free time under an appointment", () => {
    expect(friendlyError({ code: "23514", message: "you have an appointment in that time" }, limits)).toMatch(/Move or cancel/);
  });
  it("uses the configured lengths", () => {
    const text = friendlyError({ code: "22023", message: "appointment length must be between" }, limits);
    expect(text).toContain(String(limits.minDurationMin));
    expect(text).toContain(String(limits.maxDurationMin));
  });
  it("never echoes an unknown database message", () => {
    expect(friendlyError({ code: "XX000", message: "internal detail" }, limits)).not.toContain("internal detail");
  });
});

describe("friendlyError in Hebrew", () => {
  const he = getMessages("he", null);
  it("uses the caller's texts, with names", () => {
    expect(friendlyError({ code: "23P01", message: "x" }, limits, undefined, he)).toBe(he.errors.overlap);
    const both = friendlyError({ code: "23514", message: "not available at that time: Alice, Bob" }, limits, "Alice", he);
    expect(both).toContain("אצלך ואצל Bob");
  });
  it("unknown errors fall back to the Hebrew generic text", () => {
    expect(friendlyError({ code: "XX000", message: "internal detail" }, limits, undefined, he)).toBe(he.errors.generic);
  });
});
