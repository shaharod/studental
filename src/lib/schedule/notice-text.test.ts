import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { arrivedText, buttonLabel, describeSpans, noticeButtons, noticeSentence, slotRows, type NoticeTextOptions } from "./notice-text";
import type { Span } from "./types";
import { getMessages } from "@/lib/i18n/messages";

const timeZone = appConfig.calendar.timeZone;
const o: NoticeTextOptions = {
  timeZone,
  locale: appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale],
  now: DateTime.fromISO("2027-01-15T12:00", { zone: timeZone }).toISO()!,
  maxGroups: appConfig.schedule.noticeTextMaxGroups,
};
const span = (date: string, from: string, to: string): Span => ({
  start: DateTime.fromISO(`${date}T${from}`, { zone: timeZone }).toISO()!,
  end: DateTime.fromISO(`${date}T${to}`, { zone: timeZone }).toISO()!,
});
/** Every given weekday (0 = Sunday) between two dates, with the same hours. */
function weekly(from: string, to: string, weekdays: number[], start: string, end: string): Span[] {
  const out: Span[] = [];
  for (let d = DateTime.fromISO(from); d <= DateTime.fromISO(to); d = d.plus({ days: 1 })) {
    if (weekdays.includes(d.weekday % 7)) out.push(span(d.toISODate()!, start, end));
  }
  return out;
}
const n = (opened: Span[], removed: Span[] = []) => ({ actorName: "Meredith", opened, removed });

describe("slotRows", () => {
  it("one row per weekday + hours with its dates, one per single day", () => {
    const spans = [span("2027-01-20", "14:00", "17:00"), ...weekly("2027-02-28", "2027-03-29", [0, 1], "10:00", "13:00")];
    expect(slotRows(spans, o)).toEqual([
      { title: "Wed 20 Jan, 14:00–17:00", detail: "Once", repeats: false },
      { title: "Sundays, 10:00–13:00", detail: "28 Feb – 28 Mar", repeats: true },
      { title: "Mondays, 10:00–13:00", detail: "1 Mar – 29 Mar", repeats: true },
    ]);
  });
  it("nothing", () => expect(slotRows([], o)).toEqual([]));
});

describe("noticeSentence", () => {
  it("repeating weeks, one hours group", () => {
    // 2027-02-28 is a Sunday, 2027-06-27 too.
    const opened = weekly("2027-02-28", "2027-06-27", [0, 4], "10:00", "13:00");
    expect(noticeSentence(n(opened), o)).toBe("Meredith opened Sundays and Thursdays, 10:00–13:00, 28 Feb – 27 Jun.");
  });

  it("repeating weeks, several hours groups", () => {
    const opened = [...weekly("2027-02-28", "2027-03-29", [0], "10:00", "13:00"), ...weekly("2027-02-28", "2027-03-29", [1], "14:00", "16:00")];
    expect(noticeSentence(n(opened), o)).toBe("Meredith opened Sundays 10:00–13:00 and Mondays 14:00–16:00, 28 Feb – 29 Mar.");
  });

  it("repeating weeks past the group limit end with 'and more'", () => {
    // One more weekday group than the limit, each with its own hours (so none merge).
    const groups = Math.min(o.maxGroups + 1, 7);
    const opened = Array.from({ length: groups }, (_, w) => weekly("2027-02-28", "2027-03-13", [w], `${String(6 + w).padStart(2, "0")}:00`, "13:00")).flat();
    const s = noticeSentence(n(opened), o);
    expect(s).toMatch(/^Meredith opened Sundays 06:00–13:00, .* and more, 28 Feb – 1[0-3] Mar\.$/);
    expect(s.match(/–13:00/g)).toHaveLength(Math.min(o.maxGroups, groups));
  });

  it("a weekday whose hours change between dates: one group per hours, each with its dates", () => {
    // The approved notice user1 got: Mondays 10:00–11:00 twice, then 09:00–11:00 three times.
    const spans = [
      ...weekly("2027-02-01", "2027-02-08", [1], "10:00", "11:00"),
      ...weekly("2027-02-15", "2027-03-01", [1], "09:00", "11:00"),
    ];
    expect(noticeSentence(n(spans), o)).toBe("Meredith opened Mondays 10:00–11:00 (1 Feb – 8 Feb) and Mondays 09:00–11:00 (15 Feb – 1 Mar).");
  });

  it("a single date", () => {
    expect(noticeSentence(n([], [span("2027-04-11", "10:00", "13:00")]), o)).toBe("Meredith removed Sun 11 Apr, 10:00–13:00.");
  });

  it("two dates with no weekly pattern, same hours", () => {
    const removed = [span("2027-04-11", "10:00", "13:00"), span("2027-04-13", "10:00", "13:00")];
    expect(noticeSentence(n([], removed), o)).toBe("Meredith removed Sun 11 Apr and Tue 13 Apr, 10:00–13:00.");
  });

  it("dates with different hours", () => {
    const opened = [span("2027-04-11", "10:00", "13:00"), span("2027-04-13", "14:00", "15:00")];
    expect(noticeSentence(n(opened), o)).toBe("Meredith opened Sun 11 Apr 10:00–13:00 and Tue 13 Apr 14:00–15:00.");
  });

  it("changed hours on one date", () => {
    const s = noticeSentence(n([span("2027-04-11", "12:00", "14:00")], [span("2027-04-11", "10:00", "11:00")]), o);
    expect(s).toBe("Meredith changed Sun 11 Apr: opened 12:00–14:00, removed 10:00–11:00.");
  });

  it("opened and removed on different dates", () => {
    const s = noticeSentence(n([span("2027-04-11", "12:00", "14:00")], [span("2027-04-12", "10:00", "11:00")]), o);
    expect(s).toBe("Meredith opened Sun 11 Apr, 12:00–14:00, and removed Mon 12 Apr, 10:00–11:00.");
  });

  it("a slot ending at midnight ends at 24:00; another year is written", () => {
    expect(describeSpans([span("2028-01-02", "22:00", "24:00")], o)).toBe("Sun 2 Jan 2028, 22:00–24:00");
  });

  it("uses the calendar time zone, not UTC", () => {
    // 23:30 UTC on Saturday = Sunday 01:30 in Jerusalem (winter, UTC+2).
    const s: Span = { start: "2027-04-10T22:30:00Z", end: "2027-04-10T23:30:00Z" };
    expect(describeSpans([s], o)).toBe("Sun 11 Apr, 01:30–02:30");
  });
});

describe("arrivedText", () => {
  it("today, yesterday, older", () => {
    expect(arrivedText(DateTime.fromISO("2027-01-15T08:15", { zone: timeZone }).toISO()!, o)).toBe("Today, 08:15");
    expect(arrivedText(DateTime.fromISO("2027-01-14T18:40", { zone: timeZone }).toISO()!, o)).toBe("Yesterday, 18:40");
    expect(arrivedText(DateTime.fromISO("2027-01-07T09:00", { zone: timeZone }).toISO()!, o)).toBe("Thu 7 Jan, 09:00");
  });
});

describe("noticeButtons", () => {
  const s = [span("2027-04-11", "10:00", "13:00")];
  it("opened only", () => {
    expect(noticeButtons({ opened: s, removed: [], canOpenSame: true, removeChoice: null })).toEqual(["open_same"]);
    expect(noticeButtons({ opened: s, removed: [], canOpenSame: false, removeChoice: null })).toEqual([]);
  });
  it("removed only", () => {
    expect(noticeButtons({ opened: [], removed: s, canOpenSame: false, removeChoice: "remove_mine" })).toEqual(["remove_mine"]);
    expect(noticeButtons({ opened: [], removed: s, canOpenSame: false, removeChoice: "stop_showing" })).toEqual(["stop_showing"]);
    expect(noticeButtons({ opened: [], removed: s, canOpenSame: false, removeChoice: null })).toEqual([]);
  });
  it("both", () => {
    expect(noticeButtons({ opened: s, removed: s, canOpenSame: true, removeChoice: "remove_mine" })).toEqual(["open_same", "remove_mine"]);
    expect(noticeButtons({ opened: s, removed: s, canOpenSame: true, removeChoice: null })).toEqual(["open_same"]);
  });
});

describe("labels", () => {
  it("words", () => {
    expect(buttonLabel("stop_showing", "Meredith")).toBe("Stop Showing It to Meredith");
  });
});

describe("approved (my partner tapped Open the Same on my slots)", () => {
  const approved = { ...n(weekly("2027-02-28", "2027-06-27", [0], "10:00", "13:00")), kind: "approved" as const };
  it("says approved, not opened", () => {
    expect(noticeSentence(approved, o)).toBe("Meredith approved your open slots: Sundays, 10:00–13:00, 28 Feb – 27 Jun.");
  });
  it("offers only OK", () => {
    expect(noticeButtons({ ...approved, canOpenSame: true, removeChoice: null })).toEqual([]);
  });
});

describe("device added (Revision 4)", () => {
  const added = { ...n([]), kind: "device_added" as const, deviceName: "iPhone · Safari" };
  it("names the device and says what to do if it wasn't me", () => {
    expect(noticeSentence(added, o)).toMatch(/^New device added: iPhone · Safari\. If it wasn't you, remove it under Account Settings → My Devices/);
  });
  it("still a sentence without a name", () => {
    expect(noticeSentence({ ...added, deviceName: null }, o)).toMatch(/^A new device was added\./);
  });
  it("no buttons", () => {
    expect(noticeButtons({ ...added, canOpenSame: true, removeChoice: "remove_mine" })).toEqual([]);
  });
});

describe("name change (anti-scam, M5)", () => {
  const changed = { ...n([]), kind: "name_change" as const, names: { old: "Meredith Grey", new: "Meredith Shepherd" } };
  it("a fixed sentence with both full names", () => {
    expect(noticeSentence(changed, o)).toBe("Meredith Grey changed their name to Meredith Shepherd.");
  });
  it("no buttons", () => {
    expect(noticeButtons({ ...changed, canOpenSame: true, removeChoice: "remove_mine" })).toEqual([]);
  });
});

describe("Hebrew (texts = t.notices in Hebrew)", () => {
  const heT = getMessages("he", null).notices;
  const ho: NoticeTextOptions = { ...o, locale: appConfig.i18n.formatLocale.he, texts: heT };

  it("repeating weeks: weekday plurals and the joined ו", () => {
    const opened = weekly("2027-02-28", "2027-06-27", [0, 4], "10:00", "13:00");
    const s = noticeSentence(n(opened), ho);
    expect(s.startsWith("Meredith: ")).toBe(true);
    expect(s.replace(/[\u2066\u2069]/g, "")).toContain("ימי ראשון וימי חמישי, 10:00–13:00");
  });

  it("hours joined with ו- before a digit", () => {
    const day = [span("2027-03-07", "10:00", "11:00"), span("2027-03-07", "12:00", "13:00")];
    expect(describeSpans(day, ho).replace(/[\u2066\u2069]/g, "")).toContain("10:00–11:00 ו-12:00–13:00");
  });

  it("buttons and arrival time", () => {
    expect(buttonLabel("open_same", "Meredith", heT)).toBe(heT.openSame);
    expect(arrivedText(o.now, ho)).toMatch(/^היום, /);
  });
});
