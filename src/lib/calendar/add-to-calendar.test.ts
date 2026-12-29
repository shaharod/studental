import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { addMinutes, fromLocalParts } from "@/lib/calendar/time";
import {
  appointmentIcs,
  eventTitle,
  googleCalendarUrl,
  isAndroid,
  type AddToCalendarSettings,
  type CalendarCopy,
} from "./add-to-calendar";
import { ADD_TO_CALENDAR_TEXT as T } from "./add-to-calendar-text";

const { timeZone } = appConfig.calendar;
const settings: AddToCalendarSettings = { ...appConfig.calendar.addToCalendar, timeZone };

/** "20300115T070000Z" from any ISO time, independent of the code under test. */
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** The zone's offset from UTC in minutes at that moment (Asia/Jerusalem: winter +120, summer +180). Built with Intl, not luxon, so it checks the code independently. */
function offsetMin(iso: string): number {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(d);
  const n = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return (Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute")) - d.getTime()) / 60_000;
}

/** "yyyymmddTHHMM00Z" for 09:00 local on that day, from the zone's offset (assumes the offset keeps the same UTC day). */
function utcAt9(day: string, iso: string): string {
  const m = 9 * 60 - offsetMin(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day}T${pad(Math.floor(m / 60))}${pad(m % 60)}00Z`;
}

function copy(date: string, time = "09:00", over: Partial<CalendarCopy> = {}): CalendarCopy {
  const start = fromLocalParts(date, time, timeZone)!;
  return {
    appointmentId: "4f1c2b9e-0d3a-4c55-9a77-2e8b6f0c1d23",
    procedure: "Composite filling",
    patientCode: "K7Q2M",
    start,
    end: addMinutes(start, appConfig.appointment.defaultDurationMin),
    ...over,
  };
}
const winter = copy("2030-01-15");
const summer = copy("2030-07-15");
const now = new Date(winter.start);

/** The .ics text unfolded (continuation lines joined), split into lines. */
const icsLines = (ics: string) => ics.replace(/\r\n /g, "").split("\r\n");
const field = (ics: string, name: string) => icsLines(ics).find((l) => l.startsWith(`${name}:`))?.slice(name.length + 1);

describe("eventTitle", () => {
  it("is procedure · code", () => {
    expect(eventTitle(winter)).toBe(T.eventTitle("Composite filling", "K7Q2M"));
    expect(eventTitle(winter)).toBe("Composite filling · K7Q2M");
  });
  it("is the procedure alone when there's no code", () => {
    expect(eventTitle({ ...winter, patientCode: null })).toBe("Composite filling");
  });
  it("trims the procedure", () => {
    expect(eventTitle({ ...winter, procedure: "  Composite filling  " })).toBe("Composite filling · K7Q2M");
  });
});

describe("appointmentIcs", () => {
  it("has UTC times right in winter", () => {
    const ics = appointmentIcs(winter, settings, now);
    expect(field(ics, "DTSTART")).toBe(stamp(winter.start));
    expect(field(ics, "DTEND")).toBe(stamp(winter.end));
    // 09:00 local = 09:00 minus the zone's winter offset, in UTC.
    expect(field(ics, "DTSTART")).toBe(utcAt9("20300115", winter.start));
  });

  it("has UTC times right in summer (daylight saving)", () => {
    const ics = appointmentIcs(summer, settings, now);
    expect(field(ics, "DTSTART")).toBe(stamp(summer.start));
    expect(field(ics, "DTSTART")).toBe(utcAt9("20300715", summer.start));
  });

  it("uses the appointment id @ uidDomain as UID (same appointment = same UID)", () => {
    const a = appointmentIcs(winter, settings, now);
    const b = appointmentIcs({ ...winter, start: summer.start, end: summer.end }, settings, new Date(summer.start));
    expect(field(a, "UID")).toBe(`${winter.appointmentId}@${settings.uidDomain}`);
    expect(field(b, "UID")).toBe(field(a, "UID"));
  });

  it("has the title and nothing else: no DESCRIPTION, no LOCATION", () => {
    const ics = appointmentIcs(winter, settings, now);
    expect(field(ics, "SUMMARY")).toBe("Composite filling · K7Q2M");
    expect(ics).not.toContain("DESCRIPTION");
    expect(ics).not.toContain("LOCATION");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  it("escapes ',' ';' '\\' and new lines in the procedure", () => {
    const ics = appointmentIcs({ ...winter, procedure: "Scaling, root planing; quad\\1\nUR" }, settings, now);
    expect(field(ics, "SUMMARY")).toBe("Scaling\\, root planing\\; quad\\\\1\\nUR · K7Q2M");
    // No bare LF anywhere.
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
  });

  it("keeps a long Hebrew title whole after folding", () => {
    const procedure = "שחזור קומפוזיט בשן טוחנת ראשונה עליונה ימנית";
    const ics = appointmentIcs({ ...winter, procedure }, settings, now);
    for (const l of ics.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(field(ics, "SUMMARY")).toBe(`${procedure} · K7Q2M`);
  });

  it("gives the same UTC times for the same moment written with another offset", () => {
    const utcCopy = { ...winter, start: new Date(winter.start).toISOString(), end: new Date(winter.end).toISOString() };
    expect(field(appointmentIcs(utcCopy, settings, now), "DTSTART")).toBe(utcAt9("20300115", winter.start));
  });
});

describe("googleCalendarUrl", () => {
  it("is a TEMPLATE link with UTC dates and the config zone", () => {
    const url = new URL(googleCalendarUrl(winter, settings));
    expect(`${url.origin}${url.pathname}`).toBe(settings.googleUrl);
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("dates")).toBe(`${stamp(winter.start)}/${stamp(winter.end)}`);
    expect(url.searchParams.get("ctz")).toBe(timeZone);
    expect(url.searchParams.get("text")).toBe("Composite filling · K7Q2M");
  });

  it("has the right dates in summer", () => {
    const url = new URL(googleCalendarUrl(summer, settings));
    expect(url.searchParams.get("dates")).toBe(`${stamp(summer.start)}/${stamp(summer.end)}`);
    expect(url.searchParams.get("dates")!.startsWith(`${utcAt9("20300715", summer.start)}/`)).toBe(true);
  });

  it("encodes Hebrew, spaces and '&' in the title", () => {
    const procedure = "סתימה & ניקוי אבנית";
    const raw = googleCalendarUrl({ ...winter, procedure }, settings);
    // "&" inside the title must not start a new parameter.
    expect(raw.split("&").every((p) => /^[a-z]+=/.test(p) || p.startsWith(settings.googleUrl))).toBe(true);
    expect(raw).not.toMatch(/[\u0590-\u05FF ]/);
    expect(new URL(raw).searchParams.get("text")).toBe(`${procedure} · K7Q2M`);
    expect([...new URL(raw).searchParams.keys()].sort()).toEqual(["action", "ctz", "dates", "text"]);
  });

  it("has no details or location", () => {
    const url = new URL(googleCalendarUrl(winter, settings));
    expect(url.searchParams.has("details")).toBe(false);
    expect(url.searchParams.has("location")).toBe(false);
  });

  it("refuses an invalid time", () => {
    expect(() => googleCalendarUrl({ ...winter, start: "nonsense" }, settings)).toThrow();
  });
});

describe("isAndroid", () => {
  const agents = {
    androidChrome:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    androidSamsung:
      "Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36",
    androidFirefox: "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0",
    androidTablet:
      "Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    iphoneSafari:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
    iphoneChrome:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
    ipad: "Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Mobile/15E148 Safari/604.1",
    // iPadOS 13+ asks for the desktop site and looks like a Mac.
    ipadDesktop:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
    macChrome:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    windowsEdge:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
    linuxFirefox: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
  };

  it("is true for Android phones and tablets", () => {
    for (const ua of [agents.androidChrome, agents.androidSamsung, agents.androidFirefox, agents.androidTablet]) {
      expect(isAndroid(ua), ua).toBe(true);
    }
  });

  it("is false for iPhone, iPad, Mac, Windows and Linux", () => {
    for (const ua of [
      agents.iphoneSafari, agents.iphoneChrome, agents.ipad, agents.ipadDesktop,
      agents.macChrome, agents.windowsEdge, agents.linuxFirefox,
    ]) {
      expect(isAndroid(ua), ua).toBe(false);
    }
  });

  it("is false for an empty user agent", () => {
    expect(isAndroid("")).toBe(false);
  });
});

describe("updates and edge cases", () => {
  it("a later copy has a higher SEQUENCE (other calendars update instead of doubling)", () => {
    const first = appointmentIcs(winter, settings, now);
    const later = appointmentIcs(winter, settings, new Date(now.getTime() + 1000));
    expect(Number(field(later, "SEQUENCE"))).toBeGreaterThan(Number(field(first, "SEQUENCE")));
  });
  it("an empty procedure gives just the code, no leading joiner", () => {
    expect(eventTitle({ ...winter, procedure: "  " })).toBe(winter.patientCode);
  });
});
