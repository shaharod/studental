"use client";
/**
 * One row of an Inbox list (M2-H): the one-line text (bold = unread), a small grey time and "›".
 * Booking rows show their status in the soft colors of the old booking archive (Waiting grey,
 * Approved light green, Declined light red, Expired light yellow); answered schedule notices their
 * outcome word in grey. The row is a button whose name starts with the one-line text. On the Inbox
 * page each row also has a "⋯" (More) menu (Archive / Mark as Unread / Delete) that works without
 * opening the message, and in the Archive a small grey label with its box.
 */
import { MoreMenu, type MenuItem } from "@/components/inbox/more-menu";
import { BOOKING_STATUS_WORD, messageLine, rowTime } from "@/lib/inbox/summary";
import type { BookingMessageStatus, InboxMessage } from "@/lib/inbox/types";
import { BOX_LABEL, type MenuAction } from "@/lib/inbox/view";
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
  if (m.box === "schedule") { const word = m.notice.outcome ? OUTCOME_WORD[m.notice.outcome] : null; return word ? { word, color: GREY } : null; }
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
  selected = false,
  boxLabel = false,
  menu,
}: {
  message: InboxMessage;
  now: string;
  timeZone: string;
  locale: string;
  /** Approve / Decline given on this device, still waiting to be sent. */
  decidedHere?: "approve" | "decline";
  onOpen: () => void;
  /** It is the message open next to the list (wide screens): a light grey background. */
  selected?: boolean;
  /** In the Archive: a small grey "Schedule" / "Bookings" saying which box it came from. */
  boxLabel?: boolean;
  /** The row's "⋯" (More) menu (the Inbox page); none in the old pop-up. */
  menu?: { items: MenuItem[]; disabled: boolean; onChoose: (a: MenuAction) => void };
}) {
  const line = messageLine(m);
  const time = rowTime(m.createdAt, now, timeZone, locale);
  const mark = statusMark(m, decidedHere);
  return (
    <li
      className={`relative flex items-center gap-1 rounded-lg after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700 ${
        selected ? "bg-zinc-100 dark:bg-zinc-800" : ""
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? "true" : undefined}
        aria-label={`${line}${mark ? `, ${mark.word}` : ""}, ${time}${m.read ? "" : ", unread"}`}
        className={`flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left text-sm ${menu ? "ps-2" : ""}`}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={`truncate ${m.read ? "font-normal" : "font-semibold"}`} data-unread={m.read ? undefined : ""}>
            {line}
          </span>
          {boxLabel && <span className="text-xs text-zinc-500 dark:text-zinc-400">{BOX_LABEL[m.box]}</span>}
        </span>
        {mark && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${mark.color}`}>{mark.word}</span>}
        <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">{time}</span>
        {!menu && <span aria-hidden className="text-xl leading-none text-zinc-400 dark:text-zinc-500">›</span>}
      </button>
      {menu && <MoreMenu items={menu.items} disabled={menu.disabled} onChoose={menu.onChoose} className="shrink-0" />}
    </li>
  );
}
