"use client";
/**
 * One opened Inbox message (redesign 2). At the top: "‹" back to the list (phones), and Archive, Mark as
 * Unread and Delete as icons; who it is from and when it arrived; the subject.
 *
 *  - General: one row per slot and the buttons that apply (components/schedule/notice-card.tsx). An answer
 *    goes straight back to the list (the row shows the outcome word); a failed one stays with its error.
 *  - Bookings: the date, the time, the patient (the name from this device, or the code; call them, open their
 *    page), the address, the procedure; while waiting, Decline | Approve (RequestActions, with its offline
 *    queue and WhatsApp reply, which stays until Done); decided: the outcome word.
 *
 * A waiting request can't be archived (no box) and Delete first asks "Decline it?": Decline runs the
 * normal Decline (with its reply), then the message is deleted. The icons need internet.
 * After an icon, an answer, or Done after a reply: back to the list.
 */
import Link from "next/link";
import { NamesInApp } from "@/components/devices/names-in-app";
import { useState } from "react";
import { RequestActions } from "@/components/booking/request-actions";
import { MessageCircle, statusOf } from "@/components/inbox/message-row";
import { StatusPill } from "@/components/inbox/status-pill";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import { NoticeBody } from "@/components/schedule/notice-card";
import { bigButtonClass, IconButton } from "@/components/ui/button";
import { ChevronRightIcon, Icon, type IconName } from "@/components/ui/icons";
import { InfoRow, InfoRows } from "@/components/ui/info-rows";
import { patientRoute } from "@/lib/app-routes";
import type { CalendarSettings } from "@/lib/calendar/types";
import { useT } from "@/lib/i18n/client";
import { formatTime, formatTimeRange } from "@/lib/i18n/format";
import { headingOf, visitDay } from "@/lib/inbox/list";
import { messageLine } from "@/lib/inbox/summary";
import type { InboxMessage } from "@/lib/inbox/types";
import { menuActions, messageFrom, type MenuAction } from "@/lib/inbox/view";
import { arrivedText, type NoticeTextOptions } from "@/lib/schedule/notice-text";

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
  startDelete = false,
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
  onTop: (action: MenuAction) => void;
  /** A schedule button worked (the server changed): back to the list. */
  onNoticeAnswered: () => void;
  /** Approve / Decline given (`queued`: it waits on this device). */
  onDecided: (queued: boolean) => void;
  /** Delete on a waiting request: the Decline went through (`queued`: it waits on this device). */
  onDeclinedToDelete: (queued: boolean) => void;
  /** Opened by Delete in a row's menu on a waiting request: "Decline it?" shows at once. */
  startDelete?: boolean;
}) {
  const { guard } = useNeedsInternet();
  const t = useT();
  const B = t.inbox.booking;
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
  const text: NoticeTextOptions = { timeZone, locale: formatLocale, now, maxGroups: settings.schedule.noticeTextMaxGroups, texts: t.notices };

  const o = { formatLocale, timeZone };
  const status = statusOf(m, decidedHere);

  return (
    <div className="flex w-full max-w-2xl flex-col gap-3.5">
      {/* Phone: ‹ and the icons in one row, the sender under it. Computers: all in one row. */}
      <div className="flex flex-wrap items-center gap-2.5">
        <IconButton label={t.inbox.back} size="large" onClick={onBack} className="me-auto lg:hidden">
          <span className="flex -translate-x-px rtl:translate-x-px">
            <Icon name="back" weight={2.2} />
          </span>
        </IconButton>
        <span className="flex gap-2.5 lg:order-last">
          {menuActions(m, waiting).map((a) => (
            <IconButton
              key={a}
              label={t.inbox.menu[a]}
              size="large"
              tone={a === "delete" ? "danger" : "neutral"}
              onClick={() => choose(a)}
              {...guard(t.inbox.menu[a], busy || deleting !== null)}
            >
              <Icon name={ACTION_ICON[a]} />
            </IconButton>
          ))}
        </span>
        <div className="flex min-w-0 basis-full items-center gap-2.5 lg:flex-1 lg:basis-0">
          <MessageCircle message={m} size="page" />
          <p className="flex min-w-0 flex-col">
            <span className="truncate text-subhead font-semibold text-ink">{messageFrom(m, t.inbox.from)}</span>
            <span className="text-footnote text-ink-2">{arrivedText(m.createdAt, text)}</span>
          </p>
        </div>
      </div>
      <NeedsInternetNote className="-mt-2 text-end" />
      <h2 className="px-1 text-title text-ink">{headingOf(messageLine(m, t.notices))}</h2>
      {error && (
        <p role="alert" className="px-1 text-subhead text-danger">
          {error}
        </p>
      )}

      {m.box === "schedule" && <NoticeBody notice={m.notice} text={text} onAnswered={onNoticeAnswered} />}

      {m.box === "bookings" && (
        <>
          <InfoRows>
            <InfoRow icon="calendar" label={B.when}>{visitDay(m.booking.start, now, o)}</InfoRow>
            <InfoRow icon="clock" label={B.time}>
              {formatTimeRange(formatTime(m.booking.start, o), formatTime(m.booking.end, o), formatLocale)}
            </InfoRow>
            <InfoRow
              icon="person"
              label={B.patient}
              end={
                <>
                  {phone && (
                    <a
                      href={`tel:${phone}`}
                      aria-label={t.patients.page.callWho(name || m.booking.patientCode)}
                      title={t.patients.page.call}
                      className="sd-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-tint text-link"
                    >
                      <Icon name="phone" size={17} />
                    </a>
                  )}
                  <Link
                    href={patientRoute(m.booking.patientCode)}
                    aria-label={B.openPatient}
                    title={B.openPatient}
                    className="sd-press -me-2 flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-ink-2"
                  >
                    <span className="sd-flip-rtl flex">
                      <ChevronRightIcon size={16} />
                    </span>
                  </Link>
                </>
              }
            >
              {name || <bdi className="font-mono" dir="ltr">{m.booking.patientCode}</bdi>}
            </InfoRow>
            {m.booking.request?.address && <InfoRow icon="pin" label={B.address}>{m.booking.request.address}</InfoRow>}
            <InfoRow icon="tooth" label={B.procedure}>{m.booking.title}</InfoRow>
          </InfoRows>
          <NamesInApp className="-mt-2 px-3.5" />

          {deleting === "ask" && (
            <div role="group" aria-label={B.declineIt} className="flex flex-col gap-3 rounded-[0.875rem] bg-surface p-3.5 text-subhead text-ink shadow-card">
              <p>
                <span className="font-semibold">{B.declineIt}</span> {B.declineHint}
              </p>
              <div className="flex gap-2.5">
                <button type="button" onClick={() => setDeleting(null)} className={`${bigButtonClass("grey")} flex-1`}>
                  <span className="sd-press-text">{t.common.cancel}</span>
                </button>
                <button type="button" onClick={() => setDeleting("declining")} className={`${bigButtonClass("danger")} flex-1`} {...guard(B.decline)}>
                  <span className="sd-press-text">{B.decline}</span>
                </button>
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
              code={m.booking.patientCode}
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

          {!showActions && status && (
            <div className="flex flex-col items-start gap-2 px-1 text-subhead text-ink">
              <StatusPill status={status} />
              {decidedHere && m.booking.status === "waiting" && <p role="status">{t.offline.savedWillSend}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const ACTION_ICON: Record<MenuAction, IconName> = { archive: "archive", unread: "envelope", delete: "trash" };
