import { describe, expect, it, vi } from "vitest";
import { appConfig } from "@/config/app.config";
import { fromLocalParts, addMinutes } from "@/lib/calendar/time";
import { buildIcs, downloadIcs, escapeText, fold, icsFileName } from "./ics";

const tz = appConfig.calendar.timeZone;
const start = fromLocalParts("2030-01-15", "09:00", tz)!;
const end = addMinutes(start, appConfig.appointment.defaultDurationMin);
const base = { start, end, title: "Appointment with Meredith Grey", location: null, description: null, now: new Date(start) };

describe("buildIcs", () => {
  it("writes one event with UTC times and CRLF line ends", () => {
    const ics = buildIcs(base);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    const utcStart = new Date(start).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const utcEnd = new Date(end).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    expect(ics).toContain(`DTSTART:${utcStart}\r\n`);
    expect(ics).toContain(`DTEND:${utcEnd}\r\n`);
    expect(ics).toContain("SUMMARY:Appointment with Meredith Grey\r\n");
    // No bare LF anywhere.
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
  });

  it("keeps the local time right in summer too (daylight saving)", () => {
    const summer = fromLocalParts("2030-07-15", "09:00", tz)!;
    const ics = buildIcs({ ...base, start: summer, end: addMinutes(summer, 60) });
    expect(ics).toContain(`DTSTART:${new Date(summer).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`);
  });

  it("adds the address and note only when given, escaped", () => {
    expect(buildIcs(base)).not.toContain("LOCATION");
    expect(buildIcs(base)).not.toContain("DESCRIPTION");
    const ics = buildIcs({ ...base, location: "Hadassah, floor 2", description: "Bring X-rays;\nthanks" });
    expect(ics).toContain("LOCATION:Hadassah\\, floor 2\r\n");
    expect(ics).toContain("DESCRIPTION:Bring X-rays\\;\\nthanks\r\n");
  });

  it("refuses an invalid time", () => {
    expect(() => buildIcs({ ...base, start: "nonsense" })).toThrow();
  });
});

describe("escapeText", () => {
  it("escapes backslash first", () => {
    expect(escapeText("a\\b,c")).toBe("a\\\\b\\,c");
  });
});

describe("fold", () => {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  it("leaves short lines alone", () => {
    expect(fold("SUMMARY:short")).toBe("SUMMARY:short");
  });
  it("folds long lines at 75 bytes, never inside a character", () => {
    const line = "DESCRIPTION:" + "שלום ".repeat(40);
    const folded = fold(line);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(bytes(p)).toBeLessThanOrEqual(75);
    expect(parts.slice(1).every((p) => p.startsWith(" "))).toBe(true);
    // Unfolding gives the original line back.
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});

describe("icsFileName", () => {
  it("uses the local date", () => {
    expect(icsFileName(start, tz)).toBe("appointment-2030-01-15.ics");
  });
});

describe("buildIcs uid", () => {
  const uidLine = (ics: string) => ics.split("\r\n").find((l) => l.startsWith("UID:"));
  it("uses the given UID", () => {
    expect(uidLine(buildIcs({ ...base, uid: "abc-123@example" }))).toBe("UID:abc-123@example");
  });
  it("without one, makes it from the times (same times = same UID)", () => {
    const a = uidLine(buildIcs(base));
    expect(a).toMatch(/^UID:\d{8}T\d{6}Z-\d{8}T\d{6}Z@/);
    expect(uidLine(buildIcs({ ...base, now: new Date(end) }))).toBe(a);
  });
});

describe("downloadIcs", () => {
  it("saves the text as a calendar file with the given name", async () => {
    const clicks: { href: string; download: string }[] = [];
    let blob: Blob | null = null;
    const revoked: string[] = [];
    const anchor = {
      href: "", download: "",
      click() { clicks.push({ href: this.href, download: this.download }); },
      remove() {},
    };
    const g = globalThis as Record<string, unknown>;
    const saved = { document: g.document, createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
    vi.useFakeTimers();
    g.document = { createElement: () => anchor, body: { appendChild: () => {} } };
    URL.createObjectURL = (b: Blob) => { blob = b; return "blob:test"; };
    URL.revokeObjectURL = (u: string) => { revoked.push(u); };
    try {
      const ics = buildIcs(base);
      downloadIcs(ics, "appointment-2030-01-15.ics", appConfig.calendar.addToCalendar.fileUrlKeepMs);
      vi.advanceTimersByTime(appConfig.calendar.addToCalendar.fileUrlKeepMs - 1);
      expect(revoked).toEqual([]);
      expect(clicks).toEqual([{ href: "blob:test", download: "appointment-2030-01-15.ics" }]);
      expect(blob!.type).toBe("text/calendar;charset=utf-8");
      expect(await blob!.text()).toBe(ics);
      vi.runAllTimers();
      expect(revoked).toEqual(["blob:test"]);
    } finally {
      vi.useRealTimers();
      g.document = saved.document;
      URL.createObjectURL = saved.createObjectURL;
      URL.revokeObjectURL = saved.revokeObjectURL;
    }
  });
});
