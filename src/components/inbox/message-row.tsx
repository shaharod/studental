"use client";
/**
 * One row of an Inbox list (M2-H), like Mail: a blue dot and bold text while unread, the one-line
 * text, a small grey time.
 * Booking rows show their status in soft colors under the line (Waiting grey,
 * Approved light green, Declined light red, Expired light yellow); answered schedule notices their
 * outcome word in grey. The row is a button whose name starts with the one-line text. On the Inbox
 * page each row also has a "⋯" (More) menu (Archive / Mark as Unread / Delete) that works without
 * opening the message, and in the Archive a small grey label with its box.
 */
import { MoreMenu, type MenuItem } from "@/components/inbox/more-menu";
import { ChevronRightIcon } from "@/components/ui/icons";
import { bookingStatusWord, messageLine, rowTime } from "@/lib/inbox/summary";
import type { BookingMessageStatus, InboxMessage } from "@/lib/inbox/types";
import type { MenuAction } from "@/lib/inbox/view";
import { outcomeWord, type NoticeTexts } from "@/lib/schedule/notice-text";
import { useT } from "@/lib/i18n/client";

export const STATUS_COLOR: Record<BookingMessageStatus, string> = {
  waiting: "bg-fill text-ink",
  approved: "bg-tile-green/20 text-ink",
  declined: "bg-tile-red/15 text-danger",
  expired: "bg-tile-orange/20 text-ink",
};
const GREY = "bg-fill text-ink";

/** The small word after the line, with its colors (none for an unanswered notice). */
export function statusMark(m: InboxMessage, decidedHere: "approve" | "decline" | undefined, w: NoticeTexts): { word: string; color: string } | null {
  if (m.box === "schedule") { const word = m.notice.outcome ? outcomeWord(m.notice.outcome, w) : null; return word ? { word, color: GREY } : null; }
  // An answer waiting on this device to be sent already shows as given (O2).
  const status: BookingMessageStatus = decidedHere && m.booking.status === "waiting" ? (decidedHere === "approve" ? "approved" : "declined") : m.booking.status;
  return { word: bookingStatusWord(status, w), color: STATUS_COLOR[status] };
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
  /** It is the message open next to the list (wide screens): a light blue background. */
  selected?: boolean;
  /** In the Archive: a small grey "General" / "Bookings" saying which box it came from. */
  boxLabel?: boolean;
  /** The row's "⋯" (More) menu (the Inbox page); none in the old pop-up. */
  menu?: { items: MenuItem[]; disabled: boolean; onChoose: (a: MenuAction) => void };
}) {
  const t = useT();
  const line = messageLine(m, t.notices);
  const time = rowTime(m.createdAt, now, timeZone, locale);
  const mark = statusMark(m, decidedHere, t.notices);
  return (
    <li
      className={`relative flex items-center after:absolute after:start-8 after:end-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden ${
        selected ? "bg-accent-tint" : ""
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? "true" : undefined}
        aria-label={`${line}${mark ? `, ${mark.word}` : ""}, ${time}${m.read ? "" : `, ${t.inbox.unread}`}`}
        className={`flex min-h-14 min-w-0 flex-1 items-center gap-2.5 py-2.5 ps-3 text-start active:bg-fill ${menu ? "" : "pe-4"}`}
      >
        {/* The blue dot of an unread message (its place stays empty when read, so the lines keep in line). */}
        <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${m.read ? "" : "bg-accent"}`} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline gap-2">
            <span className={`min-w-0 flex-1 truncate text-ink ${m.read ? "text-body" : "text-headline"}`} data-unread={m.read ? undefined : ""}>
              {line}
            </span>
            <span className="shrink-0 text-footnote text-ink-2">{time}</span>
          </span>
          {(mark || boxLabel) && (
            <span className="flex items-center gap-2">
              {mark && <span className={`rounded-full px-2 py-0.5 text-caption font-medium ${mark.color}`}>{mark.word}</span>}
              {boxLabel && <span className="text-footnote text-ink-2">{t.inbox.boxes[m.box]}</span>}
            </span>
          )}
        </span>
        {!menu && (
          <span aria-hidden className="sd-flip-rtl text-ink-3">
            <ChevronRightIcon size={16} />
          </span>
        )}
      </button>
      {menu && <MoreMenu items={menu.items} disabled={menu.disabled} onChoose={menu.onChoose} className="shrink-0" />}
    </li>
  );
}
