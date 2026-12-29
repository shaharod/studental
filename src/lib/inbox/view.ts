/**
 * The Inbox page's helpers (M2-H redesign): which view it opens on, which messages a view lists,
 * which items a message's "⋯" (More) menu offers, who a message is from and when it arrived.
 * Pure functions (no screen, no server), so they are unit-tested.
 */
import { formatDayTime } from "@/lib/i18n/format";
import { INBOX_VIEWS, type InboxView } from "@/lib/app-routes";
import type { InboxBox, InboxCounts, InboxMessage } from "@/lib/inbox/types";

/** The view the page opens on when the address names none: Bookings only when nothing in Schedule
 *  is unread but something in Bookings is; otherwise Schedule. */
export function defaultView(c: InboxCounts | null | undefined): InboxBox {
  return c && c.schedule === 0 && c.bookings > 0 ? "bookings" : "schedule";
}

/** The address's `view` value, or null when it is missing or not a view. */
export function parseView(value: string | null | undefined): InboxView | null {
  return INBOX_VIEWS.find((v) => v === value) ?? null;
}

/** One view's list, newest first: a box's messages still in the inbox, or the Archive (both boxes). */
export function messagesInView(messages: InboxMessage[], view: InboxView): InboxMessage[] {
  return messages
    .filter((m) => (view === "archive" ? m.archived : m.box === view && !m.archived))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** The small grey label of a row in the Archive: which box it came from. */
export const BOX_LABEL: Record<InboxBox, string> = { schedule: "General", bookings: "Bookings" };

/** An item of the "⋯" (More) menu. */
export type MenuAction = "archive" | "unread" | "delete";

/** The menu's items for a message, in order. Archive: not for a waiting request (`waiting` = still
 *  waiting and not answered on this device) nor one already archived. Mark as Unread: only when read.
 *  Delete: always (on a waiting request it first asks "Decline it?"). */
export function menuActions(m: Pick<InboxMessage, "read" | "archived">, waiting: boolean): MenuAction[] {
  return [...(m.archived || waiting ? [] : (["archive"] as const)), ...(m.read ? (["unread"] as const) : []), "delete"];
}

/** Who a message is from, for the open message's header: the partner's first name, "Booking Link",
 *  or "Studental" (a new device on my own account). */
export function messageFrom(m: InboxMessage, from: { bookingLink: string; app: string } = { bookingLink: "Booking Link", app: "Studental" }): string {
  if (m.box === "bookings") return from.bookingLink;
  if (m.notice.kind === "device_added" || m.notice.kind === "start_over") return from.app;
  return m.notice.actorName.trim().split(/\s+/)[0] ?? "";
}

/** When it arrived, for the open message's header: "Mon 21 Dec, 16:05" (with the year when it isn't
 *  this year: "Mon 21 Dec 2025, 16:05"). */
export function arrivedAt(createdAt: string, now: string, timeZone: string, locale: string): string {
  return formatDayTime(createdAt, now, { formatLocale: locale, timeZone });
}
