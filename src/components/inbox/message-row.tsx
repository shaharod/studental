"use client";
/**
 * One row of an Inbox list (redesign 2): a dot and bold text while unread, a circle (the partner's initials
 * or a drawing), the line, a small time, and a grey detail line with the status.
 *  - A booking row's line is the PATIENT: the name from this device, or the code.
 *  - The row is a button whose name (for screen readers) says it all, kind of message first.
 *  - Touch screens: swipe it sideways for Archive / Delete. The row is a small sideways scroller with those
 *    two after it, so the browser itself tells a swipe from scrolling the list, in both directions of writing.
 *  - Mouse: a ⋯ menu when pointing at the row, or on it with the keyboard.
 */
import { MoreMenu, type MenuItem } from "@/components/inbox/more-menu";
import { StatusPill, WordPill } from "@/components/inbox/status-pill";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { ROW_PRESS } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { initials } from "@/lib/greeting";
import { useT } from "@/lib/i18n/client";
import { messageIcon, rowDetail, shortTime } from "@/lib/inbox/list";
import { messageLine } from "@/lib/inbox/summary";
import type { BookingMessageStatus, InboxMessage } from "@/lib/inbox/types";
import type { MenuAction } from "@/lib/inbox/view";
import { outcomeWord, type NoticeTextOptions } from "@/lib/schedule/notice-text";

/** A booking's status as this device knows it: an answer still waiting here to be sent counts as given (O2). */
export function statusOf(m: InboxMessage, decidedHere: "approve" | "decline" | undefined): BookingMessageStatus | null {
  if (m.box === "schedule") return null;
  if (decidedHere && m.booking.status === "waiting") return decidedHere === "approve" ? "approved" : "declined";
  return m.booking.status;
}

/** The circle of a message: the partner's initials, or its drawing. */
export function MessageCircle({ message: m, size, className = "" }: { message: InboxMessage; size: "row" | "page"; className?: string }) {
  const icon = messageIcon(m);
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-link ${size === "page" ? "h-10 w-10 text-subhead" : "h-9.5 w-9.5 text-sm lg:h-9 lg:w-9 lg:text-footnote"} ${className || "bg-accent-tint"}`}
    >
      {icon === "initials" ? (m.box === "schedule" && initials(m.notice.actorName)) || "?" : <Icon name={icon} size={19} weight={1.9} />}
    </span>
  );
}

export function MessageRow({
  message: m,
  text,
  name,
  decidedHere,
  onOpen,
  selected,
  boxLabel,
  menu,
}: {
  message: InboxMessage;
  text: NoticeTextOptions;
  /** The patient's name from this device (bookings). */
  name: string | undefined;
  /** Approve / Decline given on this device, still waiting to be sent. */
  decidedHere?: "approve" | "decline";
  onOpen: () => void;
  /** It is the message open next to the list (computers). */
  selected: boolean;
  /** In the Archive: a small grey "General" / "Bookings" saying which box it came from. */
  boxLabel: boolean;
  menu: { items: MenuItem[]; disabled: boolean; onChoose: (a: MenuAction) => void };
}) {
  const t = useT();
  const { guard } = useNeedsInternet();
  const kind = messageLine(m, t.notices);
  const code = m.box === "bookings" ? m.booking.patientCode : "";
  const line = m.box === "bookings" ? name || code : kind;
  const status = statusOf(m, decidedHere);
  const word = m.box === "schedule" && m.notice.outcome ? outcomeWord(m.notice.outcome, t.notices) : null;
  const detail = rowDetail(m, status, text, { was: t.inbox.was });
  const time = shortTime(m.createdAt, text.now, { formatLocale: text.locale, timeZone: text.timeZone }, t.inbox.yesterday);
  const spoken = [kind, status ? t.notices.bookingStatus[status] : word, m.box === "bookings" && line, detail, time, !m.read && t.inbox.unread];
  const swipeItems = menu.items.filter((i) => i.action !== "unread");
  return (
    <li className={`group/row relative ${selected ? "lg:bg-accent-tint" : ""}`}>
      <div className="sd-swipe flex">
        <button
          type="button"
          onClick={onOpen}
          aria-current={selected ? "true" : undefined}
          aria-label={spoken.filter(Boolean).join(", ")}
          className={`${ROW_PRESS} flex min-h-16 w-full shrink-0 snap-start items-center gap-2.5 ps-2 text-start`}
        >
          {/* The dot of an unread message (its place stays empty when read, so the lines keep in line). */}
          <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${m.read ? "" : "bg-accent"}`} />
          <MessageCircle message={m} size="row" className={selected ? "bg-accent-tint lg:bg-surface" : ""} />
          <span className="sd-row-text sd-press-text sd-press-start flex min-w-0 flex-1 flex-col justify-center gap-0.75 self-stretch border-separator py-2.5 pe-3 group-not-last/row:border-b-[0.5px]">
            <span className="flex items-baseline gap-2">
              <span className={`min-w-0 flex-1 truncate text-body text-ink lg:text-subhead ${m.read ? "" : "font-semibold"}`} data-unread={m.read ? undefined : ""}>
                {m.box === "bookings" && !name ? <bdi dir="ltr">{line}</bdi> : line}
              </span>
              <span className="shrink-0 text-footnote text-ink-2 lg:text-caption">{time}</span>
            </span>
            {(detail || status || word || boxLabel) && (
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="min-w-0 truncate text-sm text-ink-2 lg:text-footnote">{detail}</span>
                {status && <StatusPill status={status} />}
                {word && <WordPill word={word} />}
                {boxLabel && <span className="ms-auto shrink-0 text-caption text-ink-2">{t.inbox.boxes[m.box]}</span>}
              </span>
            )}
          </span>
        </button>
        {/* Behind the row's end: only touch screens have them (sd-swipe, globals.css). */}
        <span className="sd-swipe-actions flex shrink-0 snap-end">
          {swipeItems.map((i) => (
            <button
              key={i.action}
              type="button"
              aria-label={i.label}
              title={i.label}
              onClick={() => menu.onChoose(i.action)}
              className={`sd-press flex w-16 items-center justify-center ${i.danger ? "bg-danger-tint text-danger [--sd-press-bg:var(--sd-danger)]" : "bg-accent-tint text-link"}`}
              {...guard(i.label, menu.disabled)}
            >
              {i.icon}
            </button>
          ))}
        </span>
      </div>
      <MoreMenu
        items={menu.items}
        disabled={menu.disabled}
        onChoose={menu.onChoose}
        className="sd-row-more absolute inset-y-0 end-1.5 z-10 my-auto h-9 rounded-full bg-surface shadow-float"
      />
    </li>
  );
}
