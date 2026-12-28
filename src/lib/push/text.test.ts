import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { inboxRoute } from "@/lib/app-routes";
import type { NoticeTextOptions } from "@/lib/schedule/notice-text";
import { PUSH_TITLES, pushPayload, whenText, type PushItem } from "./text";

const timeZone = appConfig.calendar.timeZone;
const o: NoticeTextOptions = {
  timeZone,
  locale: appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale],
  now: DateTime.fromISO("2026-12-15T12:00", { zone: timeZone }).toISO()!,
  maxGroups: appConfig.schedule.noticeTextMaxGroups,
};
const at = (s: string) => DateTime.fromISO(s, { zone: timeZone }).toISO()!;

describe("push text", () => {
  it("a booking request says only when", () => {
    const p = pushPayload({ kind: "booking_request", sourceKey: "a1", startsAt: at("2026-12-17T10:00"), badge: 3 }, o);
    expect(p).toEqual({ title: PUSH_TITLES.bookingRequest, body: "Thu 17 Dec, 10:00", url: inboxRoute("bookings"), badge: 3, tag: "request-a1" });
  });

  it("writes the year only when it isn't this year", () => {
    expect(whenText(at("2027-01-05T09:30"), o)).toBe("Tue 5 Jan 2027, 09:30");
  });

  it("a schedule notice uses the inbox sentence", () => {
    const item: PushItem = {
      kind: "schedule_notice",
      sourceKey: "n1",
      noticeKind: "change",
      actorName: "Meredith",
      opened: [{ start: at("2026-12-20T10:00"), end: at("2026-12-20T13:00") }],
      removed: [],
      badge: 1,
    };
    const p = pushPayload(item, o);
    expect(p.title).toBe("Meredith opened shared slots");
    expect(p.body).toBe("Sun 20 Dec, 10:00–13:00");
    expect(p.url).toBe(inboxRoute("schedule"));
    expect(p.tag).toBe("notice-n1");
  });

  it("a name change says the old and the new full name (anti-scam)", () => {
    const p = pushPayload(
      { kind: "schedule_notice", sourceKey: "n3", noticeKind: "name_change", actorName: "Cristina", names: { old: "Cristina Yang", new: "Cristina Shepherd" }, opened: [], removed: [], badge: 1 },
      o,
    );
    expect(p.title).toBe("Cristina Yang changed their name");
    expect(p.body).toBe("Cristina Yang changed their name to Cristina Shepherd.");
    expect(p.url).toBe(inboxRoute("schedule"));
  });

  it("a new device says which device, nothing else", () => {
    const p = pushPayload(
      { kind: "schedule_notice", sourceKey: "n4", noticeKind: "device_added", actorName: "Meredith", deviceName: "Safari on iPhone", opened: [], removed: [], badge: 1 },
      o,
    );
    expect(p.title).toBe(PUSH_TITLES.deviceAdded);
    expect(p.body).toBe("Safari on iPhone");
    expect(p.url).toBe(inboxRoute("schedule"));
    expect(p.tag).toBe("notice-n4");
  });

  it("an approval has its own title", () => {
    const p = pushPayload(
      { kind: "schedule_notice", sourceKey: "n2", noticeKind: "approved", actorName: "Cristina", opened: [{ start: at("2026-12-20T10:00"), end: at("2026-12-20T13:00") }], removed: [], badge: 0 },
      o,
    );
    expect(p.title).toBe("Cristina approved your open slots");
    expect(p.body).toBe("Sun 20 Dec, 10:00–13:00");
  });

  it("removed, and changed hours", () => {
    const base = { kind: "schedule_notice" as const, sourceKey: "n3", noticeKind: "change" as const, actorName: "Meredith", badge: 1 };
    const a = { start: at("2026-12-20T10:00"), end: at("2026-12-20T11:00") };
    const b = { start: at("2026-12-20T12:00"), end: at("2026-12-20T14:00") };
    expect(pushPayload({ ...base, opened: [], removed: [a] }, o)).toMatchObject({ title: "Meredith removed shared slots", body: "Sun 20 Dec, 10:00–11:00" });
    expect(pushPayload({ ...base, opened: [b], removed: [a] }, o)).toMatchObject({
      title: "Meredith changed shared slots",
      body: "Opened Sun 20 Dec, 12:00–14:00. Removed Sun 20 Dec, 10:00–11:00",
    });
  });

  it("never carries anything but the allowed fields (no patient, phone, code or procedure)", () => {
    const p = pushPayload({ kind: "booking_request", sourceKey: "a1", startsAt: at("2026-12-17T10:00"), badge: 0 }, o);
    expect(Object.keys(p).sort()).toEqual(["badge", "body", "tag", "title", "url"]);
    expect(JSON.stringify(p)).not.toMatch(new RegExp(appConfig.patients.codePrefix));
  });
});
