/**
 * Shared-slot notices (M2-D): the words the inbox shows. Pure functions (no screen, no server), so
 * they are unit-tested. Times are written in the calendar's time zone, in the reader's language (texts = t.notices).
 *
 * A notice sentence groups the spans by weekday and local hours:
 *   repeating weeks  → "Meredith opened Sundays and Thursdays, 10:00–13:00, 1 Mar – 30 Jun."
 *   hours changing   → "Meredith opened Mondays 10:00–11:00 (28 Dec – 4 Jan) and Mondays 09:00–11:00 (11 Jan – 25 Jan)."
 *   one date         → "Meredith removed Sun 12 Apr, 10:00–13:00."
 *   a few dates      → "Meredith opened Sun 12 Apr and Tue 14 Apr, 10:00–13:00."
 *   changed hours    → "Meredith changed Sun 12 Apr: opened 12:00–14:00, removed 10:00–11:00."
 *   approved (my partner tapped Open the Same on my slots)
 *                    → "Meredith approved your open slots: Sundays, 10:00–13:00, 1 Mar – 30 Jun."
 * Past `maxGroups` groups (weekday groups or dates) it ends with "and more".
 */
import { DateTime } from "luxon";
import { formatAs, formatDay, formatTimeRange, weekdayName, type FormatOptions } from "@/lib/i18n/format";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import type { NoticeOutcome, ScheduleNotice, Span } from "./types";

/** The words (catalog area `notices`), already in the reader's language: `t.notices`. */
export type NoticeTexts = Messages["notices"];
/** English, for callers that don't pass texts yet. */
const english = (): NoticeTexts => getMessages("en", null).notices;

export type NoticeTextOptions = {
  timeZone: string;
  /** Date format language (CalendarSettings.formatLocale). */
  locale: string;
  /** Now (ISO): a year is written only when it isn't this year. */
  now: string;
  /** How many groups a sentence lists before "and more". */
  maxGroups: number;
  /** The words in the reader's language (`t.notices`); English when left out. */
  texts?: NoticeTexts;
};

const tx = (o: Pick<NoticeTextOptions, "texts">): NoticeTexts => o.texts ?? english();
const fmt = (o: Pick<NoticeTextOptions, "locale" | "timeZone">): FormatOptions => ({ formatLocale: o.locale, timeZone: o.timeZone });

/** One span in local terms. weekday: 0 = Sunday … 6 = Saturday. */
type Local = { date: string; weekday: number; hours: string; start: DateTime };

function toLocal(s: Span, o: NoticeTextOptions): Local {
  const a = DateTime.fromISO(s.start, { zone: o.timeZone }).setLocale(o.locale);
  const b = DateTime.fromISO(s.end, { zone: o.timeZone });
  // A slot ending at midnight ends at "24:00" of its own day, not "00:00".
  const to = b.toFormat("HH:mm") === "00:00" && b.toISODate() !== a.toISODate() ? "24:00" : b.toFormat("HH:mm");
  return { date: a.toISODate()!, weekday: a.weekday % 7, hours: formatTimeRange(a.toFormat("HH:mm"), to, o.locale), start: a };
}

/** "a", "a and b", "a, b and c"; past `max` items: "a, b, c and more". */
function joinList(items: string[], max: number, w: NoticeTexts): string {
  if (items.length > max) return `${items.slice(0, max).join(", ")} ${w.andMore}`;
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${w.and(items[items.length - 1])}`;
}

const unique = <T,>(xs: T[]) => [...new Set(xs)];

/** Hours of one date or weekday, sorted by start ("10:00–11:00", "12:00–13:00"). */
function hoursOf(ls: Local[]): string[] {
  return unique([...ls].sort((x, y) => x.start.toMillis() - y.start.toMillis()).map((l) => l.hours));
}

function dayText(d: DateTime, o: NoticeTextOptions): string {
  return formatDay(d, o.now, fmt(o));
}

function rangeText(first: DateTime, last: DateTime, o: NoticeTextOptions): string {
  const thisYear = DateTime.fromISO(o.now, { zone: o.timeZone }).year;
  const name = first.year === thisYear && last.year === thisYear ? "dayMonth" : "dateYear";
  return `${formatAs(name, first, fmt(o))} – ${formatAs(name, last, fmt(o))}`;
}

/** What a list of spans covers, without the verb: "Sundays and Thursdays, 10:00–13:00, 1 Mar – 30 Jun". */
export function describeSpans(spans: Span[], o: NoticeTextOptions): string {
  const w = tx(o);
  const ls = spans.map((s) => toLocal(s, o)).sort((x, y) => x.start.toMillis() - y.start.toMillis());
  if (ls.length === 0) return "";
  const dates = unique(ls.map((l) => l.date));
  const onDate = (d: string) => ls.filter((l) => l.date === d);
  const firstOf = (d: string) => onDate(d)[0].start;

  if (dates.length === 1) return `${dayText(ls[0].start, o)}, ${joinList(hoursOf(ls), Infinity, w)}`;

  // Weekly: some weekday comes on two or more dates.
  const weekdays = unique(dates.map((d) => onDate(d)[0].weekday));
  const weekly = weekdays.length < dates.length;

  if (!weekly) {
    // A few separate dates: list them (with their hours once, if all share the same hours).
    const perDate = dates.map((d) => ({ d, hours: hoursOf(onDate(d)).join(", ") }));
    const sameHours = unique(perDate.map((p) => p.hours)).length === 1;
    if (sameHours) return `${joinList(dates.map((d) => dayText(firstOf(d), o)), o.maxGroups, w)}, ${perDate[0].hours}`;
    return joinList(perDate.map((p) => `${dayText(firstOf(p.d), o)} ${p.hours}`), o.maxGroups, w);
  }

  // A weekday whose hours differ between its dates: one group per weekday + hours, each with its own
  // dates ("Mondays 10:00–11:00 (28 Dec – 4 Jan) and Mondays 09:00–11:00 (11 Jan – 25 Jan)"), so two
  // hour sets never read as if they overlapped on the same day.
  const hoursOnDate = (d: string) => hoursOf(onDate(d)).join(", ");
  const mixed = weekdays.some((w) => unique(dates.filter((d) => onDate(d)[0].weekday === w).map(hoursOnDate)).length > 1);
  if (mixed) {
    const runs: { weekday: number; hours: string; dates: string[] }[] = [];
    for (const d of dates) {
      const weekday = onDate(d)[0].weekday;
      const hours = hoursOnDate(d);
      const r = runs.find((x) => x.weekday === weekday && x.hours === hours);
      if (r) r.dates.push(d);
      else runs.push({ weekday, hours, dates: [d] });
    }
    const runText = (r: (typeof runs)[number]) =>
      r.dates.length === 1
        ? `${dayText(firstOf(r.dates[0]), o)} ${r.hours}`
        : `${w.weekdayPlural(r.weekday, weekdayName(r.weekday, o.locale, "long"))} ${r.hours} (${rangeText(firstOf(r.dates[0]), firstOf(r.dates[r.dates.length - 1]), o)})`;
    return joinList(runs.map(runText), o.maxGroups, w);
  }

  // Repeating: weekdays with the same hours go together ("Sundays and Thursdays, 10:00–13:00").
  const groups: { weekdays: number[]; hours: string }[] = [];
  for (const w of [...weekdays].sort((a, b) => a - b)) {
    const hours = hoursOf(ls.filter((l) => l.weekday === w)).join(", ");
    const g = groups.find((x) => x.hours === hours);
    if (g) g.weekdays.push(w);
    else groups.push({ weekdays: [w], hours });
  }
  const plural = (d: number) => w.weekdayPlural(d, weekdayName(d, o.locale, "long"));
  const range = rangeText(ls[0].start, ls[ls.length - 1].start, o);
  if (groups.length === 1) return `${joinList(groups[0].weekdays.map(plural), Infinity, w)}, ${groups[0].hours}, ${range}`;
  return `${joinList(groups.map((g) => `${joinList(g.weekdays.map(plural), Infinity, w)} ${g.hours}`), o.maxGroups, w)}, ${range}`;
}

/** One row of an opened notice: "Sundays, 10:00–13:00" with its dates, or one day ("once"). */
export type SlotRow = { title: string; detail: string; repeats: boolean };

/** The slots of an opened notice, one row per weekday + hours (repeating) or per day, soonest first. */
export function slotRows(spans: Span[], o: NoticeTextOptions): SlotRow[] {
  const w = tx(o);
  const groups = new Map<string, Local[]>();
  for (const l of spans.map((s) => toLocal(s, o)).sort((x, y) => x.start.toMillis() - y.start.toMillis())) {
    const key = `${l.weekday} ${l.hours}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  return [...groups.values()].map((ls) =>
    ls.length === 1
      ? { title: `${formatAs("day", ls[0].start, fmt(o))}, ${ls[0].hours}`, detail: w.once, repeats: false }
      : {
          title: `${w.weekdayPlural(ls[0].weekday, weekdayName(ls[0].weekday, o.locale, "long"))}, ${ls[0].hours}`,
          detail: rangeText(ls[0].start, ls[ls.length - 1].start, o),
          repeats: true,
        },
  );
}

/** The notice's sentence: "Meredith opened Sundays and Thursdays, 10:00–13:00, 1 Mar – 30 Jun." */
export function noticeSentence(
  n: Pick<ScheduleNotice, "actorName" | "opened" | "removed"> & Partial<Pick<ScheduleNotice, "kind" | "names" | "deviceName">>,
  o: NoticeTextOptions,
): string {
  const who = n.actorName;
  const w = tx(o);
  if (n.kind === "device_added") return deviceAddedSentence(n.deviceName, w);
  if (n.kind === "start_over") return startOverSentence(n.deviceName, w);
  // A fixed sentence, so a partner always sees who someone was before a rename (anti-scam, M5).
  if (n.kind === "name_change") return nameChangeSentence(n.names, who, w);
  if (n.kind === "approved") return w.approved(who, describeSpans(n.opened, o));
  if (n.opened.length > 0 && n.removed.length > 0) {
    const all = [...n.opened, ...n.removed].map((s) => toLocal(s, o));
    if (unique(all.map((l) => l.date)).length === 1) {
      const opened = joinList(hoursOf(n.opened.map((s) => toLocal(s, o))), Infinity, w);
      const removed = joinList(hoursOf(n.removed.map((s) => toLocal(s, o))), Infinity, w);
      return w.changedDay(who, dayText(all[0].start, o), opened, removed);
    }
    return w.openedAndRemoved(who, describeSpans(n.opened, o), describeSpans(n.removed, o));
  }
  if (n.opened.length > 0) return w.opened(who, describeSpans(n.opened, o));
  if (n.removed.length > 0) return w.removed(who, describeSpans(n.removed, o));
  return w.changedShared(who);
}

/** "Cristina Yang changed their name to Cristina Shepherd." (the partner's full names). */
export function nameChangeSentence(names: ScheduleNotice["names"], fallback: string, w: NoticeTexts = english()): string {
  return names ? w.nameChanged(names.old, names.new) : w.nameChangedShort(fallback);
}

/** "New device added: iPhone · Safari." (a device added to my own account; a security alert). */
export function deviceAddedSentence(deviceName: string | null | undefined, w: NoticeTexts = english()): string {
  const name = deviceName?.trim();
  return name ? w.deviceAdded(name) : w.deviceAddedUnnamed;
}

/** When the notice arrived, short: "Today, 08:15", "Yesterday, 18:40", "Thu 17 Dec, 09:00". */
export function arrivedText(createdAt: string, o: NoticeTextOptions): string {
  const t = DateTime.fromISO(createdAt, { zone: o.timeZone }).setLocale(o.locale);
  const today = DateTime.fromISO(o.now, { zone: o.timeZone }).startOf("day");
  const day = t.startOf("day");
  const time = t.toFormat("HH:mm");
  if (+day === +today) return tx(o).today(time);
  if (+day === +today.minus({ days: 1 })) return tx(o).yesterday(time);
  return `${dayText(t, o)}, ${time}`;
}

/** The buttons a notice offers. There is no OK (user, 2026-12-22): opening the message already
 *  means it was read. */
export type NoticeButton = "open_same" | "remove_mine" | "stop_showing";

/**
 * opened → Open the Same (while possible); removed → Remove Mine Too / Stop Showing It (while
 * possible); both (changed hours) → those that apply; "approved" or nothing possible → none.
 */
export function noticeButtons(
  n: Pick<ScheduleNotice, "opened" | "removed" | "canOpenSame" | "removeChoice"> & Partial<Pick<ScheduleNotice, "kind">>,
): NoticeButton[] {
  if (n.kind === "approved" || n.kind === "name_change" || n.kind === "device_added" || n.kind === "start_over") return [];
  const out: NoticeButton[] = [];
  if (n.opened.length > 0 && n.canOpenSame) out.push("open_same");
  if (n.removed.length > 0 && n.removeChoice) out.push(n.removeChoice);
  return out;
}

/** The button's words. */
export function buttonLabel(b: NoticeButton, actorName: string, w: NoticeTexts = english()): string {
  switch (b) {
    case "open_same":
      return w.openSame;
    case "remove_mine":
      return w.removeMine;
    case "stop_showing":
      return w.stopShowing(actorName);
  }
}

/** The outcome word (the Inbox row and the opened message, once answered). Old "ok" answers
 *  (from before OK was removed) show no word. */
export const OUTCOME_WORD: Record<NoticeOutcome, string | null> = {
  opened_same: "Opened the Same",
  removed_mine: "Removed Mine",
  stopped_showing: "Stopped Showing",
  ok: null,
};

/** The outcome word in the reader's language (old "ok" answers: none). Replaces OUTCOME_WORD. */
export function outcomeWord(outcome: NoticeOutcome, w: NoticeTexts = english()): string | null {
  return outcome === "ok" ? null : w.outcome[outcome];
}

/** Start Over (step 3): my account started over on a new device; names saved before were deleted. */
export function startOverSentence(deviceName: string | null | undefined, w: NoticeTexts = english()): string {
  return w.startOver(deviceName?.trim() ?? "");
}
