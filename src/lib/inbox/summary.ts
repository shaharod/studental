/**
 * The Inbox's words (M2-H): the one line a message shows in the list, its small time, and the list
 * helpers. Pure functions (no screen, no server), so they are unit-tested.
 *
 * PRIVACY: the one line never holds a patient name, phone or procedure (the user guide shows it too):
 * a schedule message names only the partner, a booking message says "New booking request".
 */
import { DateTime } from "luxon";
import { formatDay } from "@/lib/i18n/format";
import type { BookingMessageStatus, InboxBox, InboxMessage } from "@/lib/inbox/types";
import type { ScheduleNotice } from "@/lib/schedule/types";
import { getMessages } from "@/lib/i18n/messages";
import type { NoticeTexts } from "@/lib/schedule/notice-text";

/** English, for callers that don't pass texts (`t.notices`) yet. */
const english = (): NoticeTexts => getMessages("en", null).notices;

/** The one line of a schedule notice: "Cristina opened shared slots", "… removed …", "… changed …",
 *  "Cristina approved your open slots", "Cristina Yang changed their name". */
export function noticeLine(
  n: Pick<ScheduleNotice, "kind" | "actorName" | "opened" | "removed"> & Partial<Pick<ScheduleNotice, "names" | "deviceName">>,
  w: NoticeTexts = english(),
): string {
  const who = n.actorName;
  if (n.kind === "device_added") return w.lineDeviceAdded;
  if (n.kind === "start_over") return w.lineStartOver;
  if (n.kind === "name_change") return w.lineNameChange(n.names?.old || who);
  if (n.kind === "approved") return w.lineApproved(who);
  if (n.opened.length > 0 && n.removed.length === 0) return w.lineOpened(who);
  if (n.removed.length > 0 && n.opened.length === 0) return w.lineRemoved(who);
  return w.lineChanged(who);
}

/** The one line of any message. A booking message says the same whatever its status (the status
 *  mark next to it says the rest). */
export function messageLine(m: InboxMessage, w: NoticeTexts = english()): string {
  return m.box === "schedule" ? noticeLine(m.notice, w) : w.lineBookingRequest;
}

/** The small grey time of a row: today "16:05"; another day "Mon 21 Dec" (with the year when it
 *  isn't this year: "Mon 21 Dec 2025"). */
export function rowTime(createdAt: string, now: string, timeZone: string, locale: string): string {
  const t = DateTime.fromISO(createdAt, { zone: timeZone });
  const today = DateTime.fromISO(now, { zone: timeZone });
  if (t.hasSame(today, "day")) return t.toFormat("HH:mm");
  return formatDay(t, today, { formatLocale: locale, timeZone });
}

/** One tab's list: its messages in the inbox (archived false) or in the archive (true), newest first. */
export function messagesIn(messages: InboxMessage[], box: InboxBox, archived: boolean): InboxMessage[] {
  return messages
    .filter((m) => m.box === box && m.archived === archived)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** The word for a booking message's status ("Waiting", "Approved", "Declined", "Expired"). */
export const BOOKING_STATUS_WORD: Record<BookingMessageStatus, string> = {
  waiting: "Waiting",
  approved: "Approved",
  declined: "Declined",
  expired: "Expired",
};

/** The status word in the reader's language. Replaces BOOKING_STATUS_WORD. */
export function bookingStatusWord(status: BookingMessageStatus, w: NoticeTexts = english()): string {
  return w.bookingStatus[status];
}

/** The same message after a local change (read / unread), so the list updates before the reload. */
export function withRead(messages: InboxMessage[], box: InboxBox, id: string, read: boolean): InboxMessage[] {
  return messages.map((m) => (m.box === box && m.id === id ? { ...m, read } : m));
}
