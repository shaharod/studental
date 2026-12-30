/**
 * The Inbox list's words and groups (redesign 2). Pure functions (no screen, no server), so they are unit-tested.
 *
 * PRIVACY: a booking row shows the patient's name, which exists only on this device: the caller passes it
 * in and it is never sent. Push notifications use lib/inbox/summary.ts (`messageLine`), which has no name.
 */
import { DateTime } from "luxon";
import type { InboxView } from "@/lib/app-routes";
import { formatAs, formatDay, formatTime, type FormatOptions } from "@/lib/i18n/format";
import type { BookingMessageStatus, InboxMessage } from "@/lib/inbox/types";
import { describeSpans, slotRows, type NoticeTextOptions } from "@/lib/schedule/notice-text";

export type MessageGroup = { key: string; name: string; messages: InboxMessage[] };

/** A view's messages (already newest first) under small titles: Today and Earlier; the Archive by month. */
export function groupMessages(
  messages: InboxMessage[],
  view: InboxView,
  now: string,
  o: FormatOptions,
  words: { today: string; earlier: string },
): MessageGroup[] {
  const today = DateTime.fromISO(now, { zone: o.timeZone });
  const groups: MessageGroup[] = [];
  for (const m of messages) {
    const at = DateTime.fromISO(m.createdAt, { zone: o.timeZone });
    const [key, name] =
      view === "archive"
        ? [at.toFormat("yyyy-MM"), monthName(at, today, o.formatLocale)]
        : at.hasSame(today, "day")
          ? ["today", words.today]
          : ["earlier", words.earlier];
    const last = groups.at(-1);
    if (last?.key === key) last.messages.push(m);
    else groups.push({ key, name, messages: [m] });
  }
  return groups;
}

/** "December" ("December 2025" when it isn't this year). */
function monthName(at: DateTime, today: DateTime, formatLocale: string): string {
  return new Intl.DateTimeFormat(formatLocale, {
    month: "long",
    ...(at.year === today.year ? {} : { year: "numeric" }),
    timeZone: at.zoneName ?? undefined,
  }).format(at.toJSDate());
}

/** What the row's circle shows: the partner's initials, or a drawing. */
export function messageIcon(m: InboxMessage): "initials" | "mobile" | "link" | "person" {
  if (m.box === "bookings") return "link";
  if (m.notice.kind === "device_added" || m.notice.kind === "start_over") return "mobile";
  return m.notice.kind === "name_change" ? "person" : "initials";
}

/** "Thu 7 Jan": without the year when it is still to come (it is near), with it when it was in another year. */
export function visitDay(iso: string, now: string, o: FormatOptions): string {
  return Date.parse(iso) > Date.parse(now) ? formatAs("day", iso, o) : formatDay(iso, now, o);
}

/** The grey line under a row's first line. */
export function rowDetail(
  m: InboxMessage,
  status: BookingMessageStatus | null,
  text: NoticeTextOptions,
  words: { was: (name: string) => string },
): string {
  const o = { formatLocale: text.locale, timeZone: text.timeZone };
  if (m.box === "bookings") {
    const { title, start } = m.booking;
    const day = visitDay(start, text.now, o);
    // The hour matters only while the visit may still happen.
    return `${title} · ${status === "waiting" || status === "approved" ? `${day}, ${formatTime(start, o)}` : day}`;
  }
  const n = m.notice;
  if (n.kind === "device_added" || n.kind === "start_over") return n.deviceName?.trim() ?? "";
  if (n.kind === "name_change") return n.names ? words.was(n.names.old) : "";
  const spans = n.opened.length > 0 ? n.opened : n.removed;
  const rows = slotRows(spans, text);
  return rows.length === 1 && !rows[0].repeats ? rows[0].title : describeSpans(spans, text);
}

/** The row's small time: today "16:05", "Yesterday", another day "26 Dec" (with the year when it isn't this year). */
export function shortTime(createdAt: string, now: string, o: FormatOptions, yesterday: string): string {
  const at = DateTime.fromISO(createdAt, { zone: o.timeZone });
  const today = DateTime.fromISO(now, { zone: o.timeZone });
  if (at.hasSame(today, "day")) return at.toFormat("HH:mm");
  if (at.hasSame(today.minus({ days: 1 }), "day")) return yesterday;
  return formatAs(at.year === today.year ? "dayMonth" : "dateYear", at, o);
}

const SMALL_WORDS = new Set(["a", "an", "and", "the", "to", "of", "on", "in", "for"]);

/** A line as the opened message's heading, in Title Case ("Cristina Opened Shared Slots"). Hebrew has no capitals. */
export function headingOf(line: string): string {
  return line
    .split(" ")
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}
