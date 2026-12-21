"use client";
/**
 * One row of an Inbox list (M2-H): the one-line text (bold = unread), a small grey time and "›".
 * Booking rows show their status in the soft colors of the old booking archive (Waiting grey,
 * Approved light green, Declined light red, Expired light yellow); answered schedule notices their
 * outcome word in grey. The row is a button whose name starts with the one-line text.
 */
import { BOOKING_STATUS_WORD, messageLine, rowTime } from "@/lib/inbox/summary";
import type { BookingMessageStatus, InboxMessage } from "@/lib/inbox/types";
import { OUTCOME_WORD } from "@/lib/schedule/notice-text";

export const STATUS_COLOR: Record<BookingMessageStatus, string> = {
  waiting: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  approved: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  declined: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  expired: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
};
const GREY = "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";

/** The small word after the line, with its colors (none for an unanswered notice). */
export function statusMark(m: InboxMessage, decidedHere?: "approve" | "decline"): { word: string; color: string } | null {
  if (m.box === "schedule") return m.notice.outcome ? { word: OUTCOME_WORD[m.notice.outcome], color: GREY } : null;
  // An answer waiting on this device to be sent already shows as given (O2).
  const status: BookingMessageStatus = decidedHere && m.booking.status === "waiting" ? (decidedHere === "approve" ? "approved" : "declined") : m.booking.status;
  return { word: BOOKING_STATUS_WORD[status], color: STATUS_COLOR[status] };
}

export function MessageRow({
  message: m,
  now,
  timeZone,
  locale,
  decidedHere,
  onOpen,
}: {
  message: InboxMessage;
  now: string;
  timeZone: string;
  locale: string;
  /** Approve / Decline given on this device, still waiting to be sent. */
  decidedHere?: "approve" | "decline";
  onOpen: () => void;
}) {
  const line = messageLine(m);
  const time = rowTime(m.createdAt, now, timeZone, locale);
  const mark = statusMark(m, decidedHere);
  return (
    <li className="relative after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${line}${mark ? `, ${mark.word}` : ""}, ${time}${m.read ? "" : ", unread"}`}
        className="flex w-full items-center gap-3 py-2.5 text-left text-sm"
      >
        <span className={`min-w-0 flex-1 truncate ${m.read ? "font-normal" : "font-semibold"}`} data-unread={m.read ? undefined : ""}>
          {line}
        </span>
        {mark && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${mark.color}`}>{mark.word}</span>}
        <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">{time}</span>
        <span aria-hidden className="text-xl leading-none text-zinc-400 dark:text-zinc-500">›</span>
      </button>
    </li>
  );
}
