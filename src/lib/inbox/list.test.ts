import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import type { BookingMessageStatus, InboxMessage } from "@/lib/inbox/types";
import type { NoticeTextOptions } from "@/lib/schedule/notice-text";
import type { ScheduleNotice } from "@/lib/schedule/types";
import { getMessages } from "@/lib/i18n/messages";
import { groupMessages, headingOf, messageIcon, rowDetail, shortTime } from "./list";

const timeZone = appConfig.calendar.timeZone;
const locale = appConfig.i18n.formatLocale.en;
const o = { formatLocale: locale, timeZone };
const at = (s: string) => DateTime.fromISO(s, { zone: timeZone }).toISO()!;
const now = at("2026-12-29T12:00");
const words = getMessages("en", null).inbox;
const text: NoticeTextOptions = { timeZone, locale, now, maxGroups: appConfig.schedule.noticeTextMaxGroups };
const base = { read: false, archived: false, waiting: false };
const span = { start: at("2027-01-05T14:00"), end: at("2027-01-05T17:00") };

const notice = (createdAt: string, over: Partial<ScheduleNotice> = {}): InboxMessage => ({
  ...base, box: "schedule", id: createdAt, createdAt,
  notice: {
    id: "n", kind: "change", actorId: "a", actorName: "Cristina", createdAt, opened: [], removed: [],
    seen: false, outcome: null, canOpenSame: false, removeChoice: null, ...over,
  },
});
const booking = (start: string, status: BookingMessageStatus): InboxMessage => ({
  ...base, box: "bookings", id: start, createdAt: now,
  booking: {
    id: "b", appointmentId: "a", patientId: "p", patientCode: "P-7K2M", title: "Filling",
    start: at(start), end: at(start), status, decidedAt: null, request: null,
  },
});

describe("groupMessages", () => {
  const list = [notice(at("2026-12-29T09:00")), notice(at("2026-12-28T09:00")), notice(at("2025-11-02T09:00"))];
  it("Today and Earlier", () =>
    expect(groupMessages(list, "schedule", now, o, words.groups).map((g) => [g.name, g.messages.length])).toEqual([["Today", 1], ["Earlier", 2]]));
  it("the Archive by month, another year with its year", () =>
    expect(groupMessages(list, "archive", now, o, words.groups).map((g) => [g.name, g.messages.length])).toEqual([["December", 2], ["November 2025", 1]]));
  it("nothing: no groups", () => expect(groupMessages([], "archive", now, o, words.groups)).toEqual([]));
});

it("messageIcon", () => {
  expect(messageIcon(booking("2027-01-07T10:00", "waiting"))).toBe("link");
  expect(messageIcon(notice(now))).toBe("initials");
  expect(messageIcon(notice(now, { kind: "device_added" }))).toBe("mobile");
  expect(messageIcon(notice(now, { kind: "name_change" }))).toBe("person");
});

describe("rowDetail", () => {
  it("a booking: the hour only while it may still happen, no year for a coming day", () => {
    expect(rowDetail(booking("2027-01-07T10:00", "waiting"), "waiting", text, words)).toBe("Filling · Thu 7 Jan, 10:00");
    expect(rowDetail(booking("2026-12-27T10:00", "expired"), "expired", text, words)).toBe("Filling · Sun 27 Dec");
  });
  it("a notice: its slots; the device; the old name", () => {
    expect(rowDetail(notice(now, { removed: [span] }), null, text, words)).toBe("Tue 5 Jan, 14:00–17:00");
    expect(rowDetail(notice(now, { kind: "device_added", deviceName: "MacBook" }), null, text, words)).toBe("MacBook");
    expect(rowDetail(notice(now, { kind: "name_change", names: { old: "Cristina Yang", new: "Cristina Shepherd" } }), null, text, words)).toBe("Was: Cristina Yang");
  });
});

it("shortTime", () => {
  const time = (s: string) => shortTime(at(s), now, o, words.yesterday);
  expect([time("2026-12-29T00:10"), time("2026-12-28T23:50"), time("2026-12-26T09:00"), time("2025-12-26T09:00")]).toEqual(["00:10", "Yesterday", "26 Dec", "26 Dec 2025"]);
});

it("headingOf", () => {
  expect(headingOf("Cristina opened shared slots")).toBe("Cristina Opened Shared Slots");
  expect(headingOf("בקשת תור חדשה")).toBe("בקשת תור חדשה");
});
