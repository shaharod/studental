"use client";
/**
 * One opened Inbox message (M2-H), on the Inbox page (and in the old pop-up). At the top: "‹" back
 * to the list (the page hides it on wide screens), the subject (the one-line text), who it is from
 * (the partner's first name, or "Booking Link") and when it arrived, and on the right the "⋯" (More)
 * menu: Archive, Mark as Unread, Delete (red).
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
import { useState } from "react";
import { RequestActions } from "@/components/booking/request-actions";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import { NoticeBody } from "@/components/schedule/notice-card";
import { Button } from "@/components/ui/dialog";
import { MoreMenu, menuItems } from "@/components/inbox/more-menu";
import { statusMark } from "@/components/inbox/message-row";
import { patientRoute } from "@/lib/app-routes";
import { formatVisit } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import { messageLine } from "@/lib/inbox/summary";
import type { InboxMessage } from "@/lib/inbox/types";
import { arrivedAt, menuActions, messageFrom, type MenuAction } from "@/lib/inbox/view";
import { SAVED_WILL_SEND } from "@/lib/form-messages";
import type { NoticeTextOptions } from "@/lib/schedule/notice-text";

/** An item of the More menu (kept under its old name for the pop-up Inbox). */
export type TopAction = MenuAction;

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
  startDelete = false,
  backClassName = "",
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
  /** Opened by Delete in a row's menu on a waiting request: "Decline it?" shows at once. */
  startDelete?: boolean;
  /** Extra classes for the "‹" button (the page hides it on wide screens). */
  backClassName?: string;
}) {
  const { guard } = useNeedsInternet();
  /** Delete on a waiting request: asking "Decline it?", then declining. */
  const [deleting, setDeleting] = useState<"ask" | "declining" | null>(startDelete ? "ask" : null);
  const { timeZone, formatLocale } = settings;
  // Approve / Decline keeps its reply on screen until Done, while the reloaded message is no longer
  // waiting (and has no request any more): keep the request as it was when opened.
  const [request] = useState(m.box === "bookings" ? m.booking.request : null);
  const [answered, setAnswered] = useState(false);

  const waiting = m.waiting && !decidedHere;
  // Approve / Decline stay on screen (then their result and WhatsApp reply, until Done) for as long
  // as this message is open. Not the live `waiting`: an answer given here enters this device's outbox
  // before the server confirms it, which makes `decidedHere` set while RequestActions is still
  // working; that must not swap it for the decided view. Only an answer already waiting on this
  // device when the message was opened shows it as decided.
  const [decidedAtOpen] = useState(decidedHere);
  const showActions = answered || (m.waiting && !decidedAtOpen);
  const choose = (action: MenuAction) => (action === "delete" && waiting ? setDeleting("ask") : onTop(action));
  const text: NoticeTextOptions = { timeZone, locale: formatLocale, now, maxGroups: settings.schedule.noticeTextMaxGroups };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Inbox"
          title="Back to Inbox"
          className={`${iconBtn} ${GREY} -ms-2 shrink-0 text-2xl leading-none ${backClassName}`}
        >
          ‹
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1.5">
          <h2 className="text-base font-semibold">{messageLine(m)}</h2>
          <p className="text-sm">
            <span className="font-medium">{messageFrom(m)}</span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400"> · {arrivedAt(m.createdAt, now, timeZone, formatLocale)}</span>
          </p>
        </div>
        <MoreMenu
          items={menuItems(menuActions(m, waiting))}
          disabled={busy || deleting !== null}
          onChoose={choose}
          className="-me-2 shrink-0"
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
            hideArrived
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

          {request && showActions && deleting !== "ask" && (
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

          {!showActions && <Decided message={m} decidedHere={decidedHere} onOpenPatient={onCloseInbox} />}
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
