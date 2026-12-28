import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import type { BookingMessage, InboxMessage } from "@/lib/inbox/types";
import type { ScheduleNotice, Span } from "@/lib/schedule/types";
import { BOOKING_STATUS_WORD, messageLine, messagesIn, noticeLine, rowTime, withRead } from "./summary";

const timeZone = appConfig.calendar.timeZone;
const locale = appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale];
const at = (s: string) => DateTime.fromISO(s, { zone: timeZone }).toISO()!;
const now = at("2027-01-15T12:00");
const span: Span = { start: at("2027-01-17T10:00"), end: at("2027-01-17T11:00") };

function notice(over: Partial<ScheduleNotice> = {}): ScheduleNotice {
  return {
    id: "n1",
    kind: "change",
    actorId: "a1",
    actorName: "Cristina",
    createdAt: now,
    opened: [],
    removed: [],
    seen: false,
    outcome: null,
    canOpenSame: false,
    removeChoice: null,
    ...over,
  };
}

const base = { read: false, archived: false, waiting: false };
const sched = (id: string, createdAt: string, archived = false): InboxMessage => ({
  ...base,
  box: "schedule",
  id,
  createdAt,
  archived,
  notice: notice({ id, opened: [span] }),
});
const booking = (id: string, createdAt: string, over: Partial<BookingMessage> = {}): InboxMessage => ({
  ...base,
  box: "bookings",
  id,
  createdAt,
  booking: {
    id,
    appointmentId: `ap-${id}`,
    patientId: "p1",
    patientCode: "P-7",
    title: "Root Canal",
    start: span.start,
    end: span.end,
    status: "waiting",
    decidedAt: null,
    request: null,
    ...over,
  },
});

describe("noticeLine", () => {
  it("opened only", () => expect(noticeLine(notice({ opened: [span] }))).toBe("Cristina opened shared slots"));
  it("removed only", () => expect(noticeLine(notice({ removed: [span] }))).toBe("Cristina removed shared slots"));
  it("both", () => expect(noticeLine(notice({ opened: [span], removed: [span] }))).toBe("Cristina changed shared slots"));
  it("name change", () =>
    expect(noticeLine(notice({ kind: "name_change", names: { old: "Cristina Yang", new: "Cristina Shepherd" } }))).toBe("Cristina Yang changed their name"));
  it("device added", () => expect(noticeLine(notice({ kind: "device_added", deviceName: "iPhone · Safari" }))).toBe("New device added"));
  it("approved", () => expect(noticeLine(notice({ kind: "approved", opened: [span] }))).toBe("Cristina approved your open slots"));
});

describe("messageLine", () => {
  it("a booking says the same whatever its status, and never the procedure or patient", () => {
    for (const status of ["waiting", "approved", "declined", "expired"] as const) {
      const line = messageLine(booking("b1", now, { status }));
      expect(line).toBe("New booking request");
      expect(line).not.toContain("Root Canal");
      expect(line).not.toContain("P-7");
    }
  });
  it("a schedule message uses the notice line", () => expect(messageLine(sched("s1", now))).toBe("Cristina opened shared slots"));
});

describe("rowTime", () => {
  it("today: the time only", () => expect(rowTime(at("2027-01-15T16:05"), now, timeZone, locale)).toBe("16:05"));
  it("another day this year: weekday and date", () => expect(rowTime(at("2027-01-11T09:00"), now, timeZone, locale)).toBe("Mon 11 Jan"));
  it("another year: with the year", () => expect(rowTime(at("2026-12-21T09:00"), now, timeZone, locale)).toBe("Mon 21 Dec 2026"));
  it("just after midnight is today in the calendar's time zone", () =>
    expect(rowTime(at("2027-01-15T00:10"), now, timeZone, locale)).toBe("00:10"));
});

describe("messagesIn", () => {
  const list = [
    sched("s-old", at("2027-01-10T08:00")),
    booking("b1", at("2027-01-14T08:00")),
    sched("s-new", at("2027-01-15T08:00")),
    sched("s-arch", at("2027-01-12T08:00"), true),
  ];
  it("one tab's inbox, newest first", () => expect(messagesIn(list, "schedule", false).map((m) => m.id)).toEqual(["s-new", "s-old"]));
  it("one tab's archive", () => expect(messagesIn(list, "schedule", true).map((m) => m.id)).toEqual(["s-arch"]));
  it("the other tab", () => expect(messagesIn(list, "bookings", false).map((m) => m.id)).toEqual(["b1"]));
});

describe("withRead", () => {
  it("changes only that message", () => {
    const list = [sched("x", now), booking("x", now)];
    const out = withRead(list, "schedule", "x", true);
    expect(out[0].read).toBe(true);
    expect(out[1].read).toBe(false);
  });
});

it("status words", () => expect(Object.values(BOOKING_STATUS_WORD)).toEqual(["Waiting", "Approved", "Declined", "Expired"]));
