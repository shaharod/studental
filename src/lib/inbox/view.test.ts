import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import type { InboxMessage } from "@/lib/inbox/types";
import type { ScheduleNotice } from "@/lib/schedule/types";
import { arrivedAt, defaultView, menuActions, messageFrom, messagesInView, parseView } from "./view";

const timeZone = appConfig.calendar.timeZone;
const locale = appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale];
const at = (s: string) => DateTime.fromISO(s, { zone: timeZone }).toISO()!;
const now = at("2027-01-15T12:00");

const notice = (actorName = "Cristina Yang"): ScheduleNotice => ({
  id: "n",
  kind: "change",
  actorId: "a1",
  actorName,
  createdAt: now,
  opened: [],
  removed: [],
  seen: false,
  outcome: null,
  canOpenSame: false,
  removeChoice: null,
});
const base = { read: false, archived: false, waiting: false };
const sched = (id: string, createdAt: string, archived = false): InboxMessage => ({ ...base, box: "schedule", id, createdAt, archived, notice: notice() });
const booking = (id: string, createdAt: string, archived = false): InboxMessage => ({
  ...base,
  box: "bookings",
  id,
  createdAt,
  archived,
  booking: {
    id,
    appointmentId: `ap-${id}`,
    patientId: "p1",
    patientCode: "P-7",
    title: "Root Canal",
    start: now,
    end: now,
    status: "approved",
    decidedAt: now,
    request: null,
  },
});

describe("defaultView", () => {
  it("opens Bookings only when only Bookings has unread messages", () => {
    expect(defaultView({ schedule: 0, bookings: 2 })).toBe("bookings");
    expect(defaultView({ schedule: 1, bookings: 2 })).toBe("schedule");
    expect(defaultView({ schedule: 0, bookings: 0 })).toBe("schedule");
    expect(defaultView(null)).toBe("schedule");
  });
});

describe("parseView", () => {
  it("reads the three views and nothing else", () => {
    expect(parseView("schedule")).toBe("schedule");
    expect(parseView("bookings")).toBe("bookings");
    expect(parseView("archive")).toBe("archive");
    expect(parseView("1")).toBeNull();
    expect(parseView(null)).toBeNull();
  });
});

describe("messagesInView", () => {
  const ms = [
    sched("s1", at("2027-01-14T09:00")),
    booking("b1", at("2027-01-15T09:00")),
    sched("s2", at("2027-01-15T10:00"), true),
    booking("b2", at("2027-01-13T10:00"), true),
    sched("s3", at("2027-01-15T11:00")),
  ];
  it("lists a box's messages still in the inbox, newest first", () => {
    expect(messagesInView(ms, "schedule").map((m) => m.id)).toEqual(["s3", "s1"]);
    expect(messagesInView(ms, "bookings").map((m) => m.id)).toEqual(["b1"]);
  });
  it("the Archive holds both boxes together, newest first", () => {
    expect(messagesInView(ms, "archive").map((m) => m.id)).toEqual(["s2", "b2"]);
  });
});

describe("menuActions", () => {
  it("offers Archive, Mark as Unread (read only) and Delete", () => {
    expect(menuActions({ read: true, archived: false }, false)).toEqual(["archive", "unread", "delete"]);
    expect(menuActions({ read: false, archived: false }, false)).toEqual(["archive", "delete"]);
  });
  it("no Archive for a waiting request or in the Archive", () => {
    expect(menuActions({ read: true, archived: false }, true)).toEqual(["unread", "delete"]);
    expect(menuActions({ read: true, archived: true }, false)).toEqual(["unread", "delete"]);
  });
});

describe("messageFrom", () => {
  it("the partner's first name, or Booking Link", () => {
    expect(messageFrom(sched("s", now))).toBe("Cristina");
    expect(messageFrom(booking("b", now))).toBe("Booking Link");
  });
  it("Studental for a new device on my own account", () => {
    const m = sched("d", now);
    if (m.box !== "schedule") throw new Error("schedule");
    expect(messageFrom({ ...m, notice: { ...m.notice, kind: "device_added", deviceName: "iPhone · Safari" } })).toBe("Studental");
  });
});

describe("arrivedAt", () => {
  it("day and time, with the year only for another year", () => {
    expect(arrivedAt(at("2027-01-14T16:05"), now, timeZone, locale)).toBe("Thu 14 Jan, 16:05");
    expect(arrivedAt(at("2026-12-21T16:05"), now, timeZone, locale)).toBe("Mon 21 Dec 2026, 16:05");
  });
});
