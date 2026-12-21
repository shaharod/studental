"use client";
/**
 * The inbox (M2-F, two sections since M2-D): an inbox icon at the right of the greeting, on every page
 * after login, with a small red circle counting waiting booking requests + unseen schedule notices (no
 * circle when there are none; the icon always stays). Tapping it opens "Inbox" with two stacked sections:
 * Schedule (a partner's changes to shared slots, see components/schedule/notice-section.tsx; opening the
 * inbox marks them seen, so they stop counting) and Booking. Booking lists the requests (soonest first: when, procedure, the patient's name from this device or the
 * code); tapping one gives Approve | Decline and then the WhatsApp reply. Under them, an archive icon (M2-F2)
 * opens the past requests (no longer waiting), newest decision first, with the outcome word; tapping
 * one opens the patient's page. Past is loaded when the list opens and again after a decision, not on every page.
 * Offline (O2): Approve / Decline still work; an answer waiting on this device to be sent no longer counts
 * or shows as waiting for a decision. Past reloads once the waiting answers are sent.
 * Push (N1): the Inbox opens by itself on an address with ?inbox=1 (a tapped notification), and the
 * param is then removed; the app icon's number follows the red count (while online: an offline copy
 * may be older than what a push set); a push arriving while the app is open refreshes the count.
 */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { RequestActions } from "@/components/booking/request-actions";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { PatientsWaitingReporter } from "@/components/patients/patients-waiting";
import { Dialog } from "@/components/ui/dialog";
import { ArchiveIcon, InboxIcon } from "@/components/ui/icons";
import { INBOX_PARAM, patientRoute } from "@/lib/app-routes";
import { setAppBadgeCount } from "@/lib/push/badge";
import { PUSH_SW_MESSAGES } from "@/lib/push/types";
import type { BookingRequest, PastBookingRequest, PastRequestOutcome } from "@/lib/booking/types";
import { formatVisit } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import { listPastRequests } from "@/server/booking/actions";
import { useConnection } from "@/components/offline/connection";
import { withOfflineCopy } from "@/lib/offline/copy";
import { useOutbox } from "@/components/offline/outbox";
import { withoutDecided } from "@/lib/booking/waiting";
import { OUTBOX_SENT_EVENT } from "@/lib/offline/types";
import { ScheduleSection } from "@/components/schedule/notice-section";
import { SectionHeading } from "@/components/schedule/notice-heading";
import { markNoticesSeen } from "@/server/schedule/actions";

const OUTCOME_WORD: Record<PastRequestOutcome, string> = {
  approved: "Approved",
  declined: "Declined",
  expired: "Expired",
};

/** Soft colors for the outcome word (user's choice): light green, light red, light yellow. */
const OUTCOME_COLOR: Record<PastRequestOutcome, string> = {
  approved: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  declined: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  expired: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
};

/** The Past list: still loading, loaded, or failed (the rest of the dialog keeps working). */
type PastState = { kind: "loading" } | { kind: "ok"; rows: PastBookingRequest[] } | { kind: "error"; message: string };

export function RequestsInbox({
  requests: fromServer,
  noticeCount,
  now,
  settings,
  userId,
  badgeMax,
  iconSize,
}: {
  /** Icon size (px), the same as the book icon next to it (config nav.headerIconSize). */
  iconSize: number;
  /** Above this many the circle says "<badgeMax>+" (config nav.requestBadgeMax), so it stays small. */
  badgeMax: number;
  requests: BookingRequest[];
  /** Schedule notices not seen yet (M2-D, server scheduleNoticeCount()). */
  noticeCount: number;
  now: string;
  settings: CalendarSettings;
  userId: string;
}) {
  const router = useRouter();
  const [listOpen, setListOpen] = useState(false);
  const [past, setPast] = useState<PastState>({ kind: "loading" });
  /** Only the newest load may write (a slow older answer must not overwrite a newer one). */
  const loadSeq = useRef(0);
  const { online, reportCopy } = useConnection();
  // Requests answered on this device whose answer waits to be sent are no longer waiting for me.
  const { waiting } = useOutbox();
  const requests = withoutDecided(fromServer, waiting);

  // Through the device copy (O1): offline, the past requests saved earlier.
  const loadPast = async () => {
    const seq = ++loadSeq.current;
    setPast((p) => (p.kind === "ok" ? p : { kind: "loading" }));
    try {
      const res = await withOfflineCopy(userId, "booking:past", listPastRequests);
      if (seq !== loadSeq.current) return;
      if (res.ok && res.savedAt !== null) reportCopy(res.savedAt);
      setPast(res.ok ? { kind: "ok", rows: res.data } : { kind: "error", message: res.error });
    } catch {
      if (seq === loadSeq.current) setPast({ kind: "error", message: "Couldn't load past requests." });
    }
  };

  // Waiting answers were sent: the past requests changed (the waiting ones come again with the page).
  const loadPastRef = useRef(loadPast);
  useEffect(() => {
    loadPastRef.current = loadPast;
  });
  useEffect(() => {
    if (!listOpen) return;
    const onSent = () => void loadPastRef.current();
    window.addEventListener(OUTBOX_SENT_EVENT, onSent);
    return () => window.removeEventListener(OUTBOX_SENT_EVENT, onSent);
  }, [listOpen]);

  const openList = () => {
    setListOpen(true);
    void loadPast(); // the old rows stay until the new ones arrive
    if (!online) return;
    // The schedule notices I see now stop counting; then the page comes again with the new count (and
    // the waiting requests, which may have changed elsewhere: calendar, another device, a patient).
    const seen = noticeCount > 0 ? markNoticesSeen().catch(() => null) : Promise.resolve(null);
    void seen.then(() => router.refresh());
  };
  const count = requests.length + noticeCount;

  // N1: opened from a notification (?inbox=1): open the Inbox, then take the param out of the address
  // (no history entry), so a reload or Back doesn't open it again.
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const fromNotification = searchParams.has(INBOX_PARAM);
  const openListRef = useRef(openList);
  useEffect(() => {
    openListRef.current = openList;
  });
  useEffect(() => {
    if (!fromNotification) return;
    openListRef.current();
    const rest = new URLSearchParams(window.location.search);
    rest.delete(INBOX_PARAM);
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [fromNotification, pathname, router]);

  // N1: the app icon shows the same number as the red circle (only while online, see above).
  useEffect(() => {
    if (online) void setAppBadgeCount(count);
  }, [count, online]);

  // N1: a push arrived while the app is open: get the fresh count. One refresh at a time; pushes
  // during one ask for exactly one more after it. Not while offline (a failing refresh reloads the page).
  const [refreshing, startRefresh] = useTransition();
  const refreshingRef = useRef(false);
  const refreshAgain = useRef(false);
  const onlineRef = useRef(online);
  useEffect(() => {
    refreshingRef.current = refreshing;
    onlineRef.current = online;
  });
  useEffect(() => {
    if (refreshing || !refreshAgain.current) return;
    refreshAgain.current = false;
    if (online) startRefresh(() => router.refresh());
  }, [refreshing, online, router]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== PUSH_SW_MESSAGES.arrived || !onlineRef.current) return;
      if (refreshingRef.current) refreshAgain.current = true;
      else startRefresh(() => router.refresh());
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return (
    <>
      {/* O2: patient changes waiting to be sent, counted in the sign. */}
      <PatientsWaitingReporter dbName={settings.localDbName} userId={userId} />
      <button
        type="button"
        onClick={openList}
        aria-label={count === 0 ? "Inbox" : `Inbox: ${count}`}
        title="Inbox"
        className="relative block rounded-full"
        style={{ color: "var(--foreground)", padding: 4, margin: -4 }}
      >
        <InboxIcon size={iconSize} />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute flex items-center justify-center rounded-full font-semibold text-white"
            // Set here, not with style classes, so a phone with an old cached stylesheet still shows it.
            style={{
              top: -2,
              right: -4,
              minWidth: 18,
              height: 18,
              padding: "0 5px",
              fontSize: 11,
              lineHeight: "18px",
              background: "#dc2626",
              boxShadow: "0 0 0 2px var(--background)",
            }}
          >
            {count > badgeMax ? `${badgeMax}+` : count}
          </span>
        )}
      </button>
      {listOpen && (
        <InboxPanel
          requests={requests}
          past={past}
          onScheduleAnswered={() => router.refresh()}
          onDecided={(queued) => {
            if (queued) return; // it waits on this device: nothing changed on the server yet
            router.refresh();
            void loadPast();
          }}
          now={now}
          settings={settings}
          userId={userId}
          onClose={() => setListOpen(false)}
        />
      )}
    </>
  );
}

/** The open inbox. Mounted only while open, so the device's patient store (names) is opened here and
 *  not on every page: a second copy of it next to a page's own (e.g. the patient page) raced it. */
function InboxPanel({
  requests,
  past,
  onDecided,
  onScheduleAnswered,
  now,
  settings,
  userId,
  onClose,
}: {
  requests: BookingRequest[];
  past: PastState;
  /** After Approve / Decline: reload the waiting and past requests (`queued`: the answer waits on this device). */
  onDecided: (queued: boolean) => void;
  /** A schedule notice was answered: the calendar and the count changed. */
  onScheduleAnswered: () => void;
  now: string;
  settings: CalendarSettings;
  userId: string;
  onClose: () => void;
}) {
  const local = useLocalPatients(settings, userId);
  const { timeZone, formatLocale } = settings;
  /** The request being decided (kept after the decision, for the reply). */
  const [chosen, setChosen] = useState<BookingRequest | null>(null);
  /** The archive (past requests) under the waiting ones: closed until its icon is tapped. */
  const [archiveOpen, setArchiveOpen] = useState(false);
  const nameOf = (r: { patientId: string }) => local.byId.get(r.patientId)?.name;
  const when = (r: { start: string; end: string }) => formatVisit(r.start, r.end, now, timeZone, formatLocale);

  return (
    <>
      {!chosen && (
        <Dialog title="Inbox" onClose={onClose}>
          <div className="flex flex-col gap-6">
            <ScheduleSection userId={userId} settings={settings} now={now} onAnswered={onScheduleAnswered} />
            <section aria-labelledby="booking-heading" className="flex flex-col gap-2">
              <SectionHeading id="booking-heading" title="Booking" count={requests.length} />
              {requests.length === 0 && <p className="text-sm text-zinc-500 dark:text-zinc-400">Nothing new</p>}
              <ul className="flex flex-col">
                {requests.map((r) => (
                  <li
                    key={r.appointmentId}
                    className="relative after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700"
                  >
                    <button type="button" onClick={() => setChosen(r)} className="flex w-full items-center gap-3 py-2.5 text-left text-sm">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="font-medium">
                          {r.title} · {nameOf(r) || <span className="font-mono" dir="ltr">{r.patientCode}</span>}
                        </span>
                        <span className="text-zinc-600 dark:text-zinc-400">{when(r)}</span>
                      </span>
                      <span aria-hidden className="text-xl text-zinc-400 dark:text-zinc-500">›</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex flex-col items-start gap-1">
                <button
                  type="button"
                  onClick={() => setArchiveOpen((o) => !o)}
                  aria-expanded={archiveOpen}
                  aria-controls="past-requests"
                  aria-label="Past requests"
                  title="Past Requests"
                  className="-m-1 flex items-center gap-1 rounded-md p-1 text-zinc-600 dark:text-zinc-400"
                >
                  <ArchiveIcon />
                  <span aria-hidden className="inline-block text-lg leading-none transition-transform" style={{ transform: archiveOpen ? "rotate(90deg)" : "none" }}>
                    ›
                  </span>
                </button>
                <p className="text-xs italic text-zinc-400 dark:text-zinc-500">Archive · saved for {settings.booking.pastKeepDays} days</p>
              </div>
              {archiveOpen && (
                <section id="past-requests" aria-label="Past" className="mt-2">
                  {past.kind === "loading" && <p className="py-2 text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>}
                  {past.kind === "error" && (
                    <p role="alert" className="py-2 text-sm text-zinc-600 dark:text-zinc-400">
                      {past.message}
                    </p>
                  )}
                  {past.kind === "ok" && past.rows.length === 0 && (
                    <p className="py-2 text-sm text-zinc-500 dark:text-zinc-400">No past requests.</p>
                  )}
                  {past.kind === "ok" && past.rows.length > 0 && (
                    <ul className="flex flex-col">
                      {past.rows.map((r) => (
                        <li
                          key={r.id}
                          className="relative after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700"
                        >
                          <Link href={patientRoute(r.patientCode)} onClick={onClose} className="flex w-full items-center gap-3 py-2.5 text-left text-sm">
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="font-medium">
                                {r.title} · {nameOf(r) || <span className="font-mono" dir="ltr">{r.patientCode}</span>}
                              </span>
                              <span className="text-zinc-600 dark:text-zinc-400">{when(r)}</span>
                            </span>
                            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${OUTCOME_COLOR[r.outcome]}`}>
                              {OUTCOME_WORD[r.outcome]}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </section>
          </div>
        </Dialog>
      )}

      {chosen && (
        <Dialog title={`Booking Request · ${chosen.title}`} onClose={() => setChosen(null)}>
          <div className="flex flex-col gap-4 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
              <dt className="text-zinc-500 dark:text-zinc-400">When</dt>
              <dd>{when(chosen)}</dd>
              <dt className="text-zinc-500 dark:text-zinc-400">Patient</dt>
              <dd>{nameOf(chosen) || <span className="font-mono" dir="ltr">{chosen.patientCode}</span>}</dd>
              {chosen.address && (
                <>
                  <dt className="text-zinc-500 dark:text-zinc-400">Address</dt>
                  <dd>{chosen.address}</dd>
                </>
              )}
            </dl>
            <RequestActions
              appointmentId={chosen.appointmentId}
              title={chosen.title}
              start={chosen.start}
              request={chosen}
              name={nameOf(chosen)}
              phone={local.byId.get(chosen.patientId)?.phone}
              settings={settings}
              onDecided={(_, queued) => onDecided(queued)}
              onClose={() => setChosen(null)}
            />
          </div>
        </Dialog>
      )}
    </>
  );
}
