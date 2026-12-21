"use client";
/**
 * One opened Inbox message (M2-H), inside the Inbox dialog. At the top: "‹" back to the list and,
 * on the right, one "⋯" button (More) with a small menu: Archive, Mark as Unread, Delete (red).
 *
 *  - Schedule: the full notice sentence, when it arrived, and its buttons (M2-D). An answer goes
 *    straight back to the list (the row shows the outcome word); a failed one stays with its error.
 *  - Bookings: When, Patient (the name from this device, or the code), Address, the procedure; while
 *    waiting, Approve | Decline (RequestActions, with its offline queue and WhatsApp reply); decided:
 *    the outcome word and "Open Patient Page". After Approve / Decline the WhatsApp reply stays until
 *    Done, which goes back to the list.
 *
 * A waiting request can't be archived (no box) and Delete first asks "Decline it?": Decline runs the
 * normal Decline (with its reply), then the message is deleted. The menu's items need internet.
 * After an item, an answer, or Done after a reply: back to the list.
 */
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RequestActions } from "@/components/booking/request-actions";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import { NoticeBody } from "@/components/schedule/notice-card";
import { Button } from "@/components/ui/dialog";
import { ArchiveIcon, MoreIcon, TrashIcon } from "@/components/ui/icons";
import { statusMark } from "@/components/inbox/message-row";
import { patientRoute } from "@/lib/app-routes";
import { formatVisit } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import type { InboxMessage } from "@/lib/inbox/types";
import { SAVED_WILL_SEND } from "@/lib/form-messages";
import type { NoticeTextOptions } from "@/lib/schedule/notice-text";

export type TopAction = "archive" | "unread" | "delete";

const iconBtn = "flex h-9 w-9 items-center justify-center rounded-full hover:bg-zinc-100 disabled:opacity-40 dark:hover:bg-zinc-800";
const GREY = "text-zinc-600 dark:text-zinc-400";

export function OpenedMessage({
  message: m,
  settings,
  now,
  name,
  phone,
  decidedHere,
  busy,
  error,
  onBack,
  onTop,
  onNoticeAnswered,
  onDecided,
  onDeclinedToDelete,
  onCloseInbox,
}: {
  message: InboxMessage;
  settings: CalendarSettings;
  now: string;
  /** The patient's name and phone from this device (bookings; undefined when not saved here). */
  name: string | undefined;
  phone: string | undefined;
  /** Approve / Decline given on this device, still waiting to be sent. */
  decidedHere?: "approve" | "decline";
  /** A top icon's action is running. */
  busy: boolean;
  /** The last top action failed: its message. */
  error: string | null;
  onBack: () => void;
  onTop: (action: TopAction) => void;
  /** A schedule button worked (the server changed): back to the list. */
  onNoticeAnswered: () => void;
  /** Approve / Decline given (`queued`: it waits on this device). */
  onDecided: (queued: boolean) => void;
  /** Delete on a waiting request: the Decline went through (`queued`: it waits on this device). */
  onDeclinedToDelete: (queued: boolean) => void;
  /** "Open Patient Page" leaves the Inbox. */
  onCloseInbox: () => void;
}) {
  const { guard } = useNeedsInternet();
  /** Delete on a waiting request: asking "Decline it?", then declining. */
  const [deleting, setDeleting] = useState<"ask" | "declining" | null>(null);
  const { timeZone, formatLocale } = settings;
  // Approve / Decline keeps its reply on screen until Done, while the reloaded message is no longer
  // waiting (and has no request any more): keep the request as it was when opened.
  const [request] = useState(m.box === "bookings" ? m.booking.request : null);
  const [answered, setAnswered] = useState(false);

  const waiting = m.waiting && !decidedHere;
  const showArchive = !m.archived && !waiting;
  const choose = (action: TopAction) => (action === "delete" && waiting ? setDeleting("ask") : onTop(action));
  const text: NoticeTextOptions = { timeZone, locale: formatLocale, now, maxGroups: settings.schedule.noticeTextMaxGroups };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} aria-label="Back to Inbox" title="Back to Inbox" className={`${iconBtn} ${GREY} -ms-2 text-2xl leading-none`}>
          ‹
        </button>
        <MoreMenu
          items={[
            ...(showArchive ? [{ action: "archive" as const, label: "Archive", icon: <ArchiveIcon /> }] : []),
            { action: "unread" as const, label: "Mark as Unread" },
            { action: "delete" as const, label: "Delete", icon: <TrashIcon />, danger: true },
          ]}
          disabled={busy || deleting !== null}
          onChoose={choose}
        />
      </div>
      <NeedsInternetNote className="-mt-2 text-end" />
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      {m.box === "schedule" && (
        <>
          <NoticeBody
            notice={m.notice}
            text={text}
            past={m.notice.outcome !== null}
            onAnswered={onNoticeAnswered}
          />
        </>
      )}

      {m.box === "bookings" && (
        <div className="flex flex-col gap-4 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            <dt className="text-zinc-500 dark:text-zinc-400">When</dt>
            <dd>{formatVisit(m.booking.start, m.booking.end, now, timeZone, formatLocale)}</dd>
            <dt className="text-zinc-500 dark:text-zinc-400">Patient</dt>
            <dd>{name || <span className="font-mono" dir="ltr">{m.booking.patientCode}</span>}</dd>
            {m.booking.request?.address && (
              <>
                <dt className="text-zinc-500 dark:text-zinc-400">Address</dt>
                <dd>{m.booking.request.address}</dd>
              </>
            )}
            <dt className="text-zinc-500 dark:text-zinc-400">Procedure</dt>
            <dd>{m.booking.title}</dd>
          </dl>

          {deleting === "ask" && (
            <div role="group" aria-label="Decline it?" className="flex flex-col gap-3 rounded-lg border border-zinc-300 p-3 dark:border-zinc-700">
              <p>
                <span className="font-semibold">Decline it?</span> The patient can pick another time from the same link.
              </p>
              <div className="flex flex-col gap-2">
                <Button variant="danger" onClick={() => setDeleting("declining")} {...guard("Decline")}>
                  Decline
                </Button>
                <Button onClick={() => setDeleting(null)}>Cancel</Button>
              </div>
            </div>
          )}

          {request && (waiting || answered) && deleting !== "ask" && (
            <RequestActions
              key={deleting ?? "normal"}
              appointmentId={m.booking.appointmentId}
              title={m.booking.title}
              start={m.booking.start}
              request={request}
              name={name}
              phone={phone}
              settings={settings}
              declineNow={deleting === "declining"}
              onDecided={(_, queued) => {
                setAnswered(true);
                if (deleting === "declining") onDeclinedToDelete(queued);
                else onDecided(queued);
              }}
              onClose={onBack}
            />
          )}

          {!waiting && !answered && <Decided message={m} decidedHere={decidedHere} onOpenPatient={onCloseInbox} />}
        </div>
      )}
    </div>
  );
}

/** A booking no longer waiting: its outcome word, and the patient's page. */
function Decided({
  message: m,
  decidedHere,
  onOpenPatient,
}: {
  message: InboxMessage & { box: "bookings" };
  decidedHere?: "approve" | "decline";
  onOpenPatient: () => void;
}) {
  const mark = statusMark(m, decidedHere);
  return (
    <div className="flex flex-col items-start gap-3">
      {mark && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${mark.color}`}>{mark.word}</span>}
      {decidedHere && m.booking.status === "waiting" && <p role="status">{SAVED_WILL_SEND}</p>}
      <Link href={patientRoute(m.booking.patientCode)} onClick={onOpenPatient} className="font-medium underline underline-offset-2">
        Open Patient Page
      </Link>
    </div>
  );
}

type MenuItem = { action: TopAction; label: string; icon?: React.ReactNode; danger?: boolean };

/** The "⋯" button and its small menu. Tapping outside or Escape closes it (Escape doesn't close the
 *  Inbox while the menu is open). Items need internet. */
function MoreMenu({ items, disabled, onChoose }: { items: MenuItem[]; disabled: boolean; onChoose: (a: TopAction) => void }) {
  const { guard } = useNeedsInternet();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  // Where the menu sits on the screen: fixed, so the sheet's own scrolling box never cuts it off.
  // Under the button, or above it when there isn't room below. Set on the element before it is
  // painted (it starts hidden).
  useLayoutEffect(() => {
    const m = menu.current;
    const b = button.current?.getBoundingClientRect();
    if (!open || !m || !b) return;
    const GAP = 4;
    const EDGE = 8;
    const below = b.bottom + GAP;
    const top = below + m.offsetHeight <= window.innerHeight - EDGE ? below : Math.max(EDGE, b.top - GAP - m.offsetHeight);
    m.style.top = `${top}px`;
    m.style.right = `${Math.max(EDGE, window.innerWidth - b.right)}px`;
    m.style.visibility = "visible";
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // A tap outside only closes the menu: its click doesn't also reach what is under it (e.g. the
    // dark background, which would close the whole Inbox). One-shot, set up here because closing the
    // menu removes this effect before that click arrives.
    const onDown = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      const swallow = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      document.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 600);
      setOpen(false);
    };
    // Capture: before the Dialog's own Escape listener, which would close the whole Inbox.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
      button.current?.focus();
    };
    // The menu is fixed to the screen: if the sheet scrolls or the window changes size, close it.
    const onMove = (e: Event) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    // The first item gets the focus (keyboard users can go on with Tab).
    box.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-label="More"
        title="More"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`${iconBtn} ${GREY} -me-2`}
      >
        <MoreIcon />
      </button>
      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label="More"
          style={{ top: 0, right: 0, visibility: "hidden" }}
          className="fixed z-[60] flex min-w-44 flex-col rounded-xl border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          {items.map((it) => (
            <button
              key={it.action}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onChoose(it.action);
              }}
              className={`flex items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-zinc-100 disabled:opacity-40 dark:hover:bg-zinc-800 ${
                it.danger ? "text-red-600 dark:text-red-400" : ""
              }`}
              {...guard(it.label)}
            >
              <span aria-hidden className={`flex w-5 justify-center ${it.danger ? "" : GREY}`}>
                {it.icon}
              </span>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
