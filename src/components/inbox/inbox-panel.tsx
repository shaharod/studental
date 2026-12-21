"use client";
/**
 * The open Inbox (M2-H), Gmail-like. Two tabs, Schedule | Bookings, each with its unread count. A
 * list of one-line messages per tab, newest first, bold while unread. Tapping one opens it (marks it
 * read) in the same dialog; on it, the "⋯" More menu: Archive / Mark as Unread / Delete. The box icon next to the tabs
 * shows the tab's archive (messages move there by hand or after settings.inbox.keepDays; kept
 * settings.inbox.archiveKeepDays days).
 *
 * Mounted by the shell only while open, so the device's patient store (names) is opened here and not
 * on every page. Loads listInbox() through the device copy (O1) when it opens and after each change;
 * only the newest load writes. Offline: the saved copy; opening a message then does NOT mark it read
 * (no device-only state), and the actions that need the server are turned off.
 */
import { useEffect, useRef, useState } from "react";
import { InboxTabs } from "@/components/inbox/inbox-tabs";
import { MessageRow } from "@/components/inbox/message-row";
import { OpenedMessage, type TopAction } from "@/components/inbox/opened-message";
import { useConnection } from "@/components/offline/connection";
import { useOutbox } from "@/components/offline/outbox";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { Dialog } from "@/components/ui/dialog";
import { ArchiveIcon } from "@/components/ui/icons";
import { waitingDecisions } from "@/lib/booking/waiting";
import type { CalendarSettings } from "@/lib/calendar/types";
import { messagesIn, withRead } from "@/lib/inbox/summary";
import type { Inbox, InboxBox, InboxCounts, InboxMessage, MessageRef } from "@/lib/inbox/types";
import { withOfflineCopy } from "@/lib/offline/copy";
import { OUTBOX_SENT_EVENT } from "@/lib/offline/types";
import { archiveMessage, deleteMessage, listInbox, markMessageRead } from "@/server/inbox/actions";

type State = { kind: "loading" } | { kind: "ok"; inbox: Inbox } | { kind: "error"; message: string };

const ref = (m: InboxMessage): MessageRef => ({ box: m.box, id: m.id });

const SERVER_DOWN = "Couldn't reach the server. Please try again.";

export function InboxPanel({
  settings,
  userId,
  now,
  initialTab,
  onCounts,
  onServerChanged,
  onClose,
}: {
  settings: CalendarSettings;
  userId: string;
  now: string;
  initialTab: InboxBox;
  /** After every fresh load and every change (read, unread, archive, delete, answer). */
  onCounts: (c: InboxCounts) => void;
  /** An answer / decision changed the calendar or the requests: the shell refreshes the page. */
  onServerChanged: () => void;
  onClose: () => void;
}) {
  const local = useLocalPatients(settings, userId);
  const { online, reportCopy } = useConnection();
  const { waiting: outbox } = useOutbox();
  const decidedHere = waitingDecisions(outbox);

  const [state, setState] = useState<State>({ kind: "loading" });
  const [tab, setTab] = useState<InboxBox>(initialTab);
  const [archiveView, setArchiveView] = useState(false);
  /** The opened message as it was when tapped: still shown if a reload no longer has it (e.g. the
   *  Decline reply after Delete, until Done). */
  const [opened, setOpened] = useState<InboxMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // The shell's callbacks may be new functions on every render: read them through refs.
  const onCountsRef = useRef(onCounts);
  const onServerChangedRef = useRef(onServerChanged);
  useEffect(() => {
    onCountsRef.current = onCounts;
    onServerChangedRef.current = onServerChanged;
  });

  /** Only the newest load may write (a slow older answer must not overwrite a newer one). */
  const loadSeq = useRef(0);
  const load = async () => {
    const seq = ++loadSeq.current;
    try {
      const res = await withOfflineCopy(userId, "inbox", listInbox);
      if (seq !== loadSeq.current) return;
      if (!res.ok) {
        setState((s) => (s.kind === "ok" ? s : { kind: "error", message: res.error }));
        return;
      }
      setState({ kind: "ok", inbox: res.data });
      // A saved copy's counts may be old: only fresh ones go to the shell.
      if (res.savedAt === null) onCountsRef.current(res.data.counts);
      else reportCopy(res.savedAt);
    } catch {
      if (seq === loadSeq.current) setState((s) => (s.kind === "ok" ? s : { kind: "error", message: "Couldn't load the inbox." }));
    }
  };
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    void loadRef.current();
  }, []);
  // Answers waiting on this device were sent: the messages changed.
  useEffect(() => {
    const onSent = () => void loadRef.current();
    window.addEventListener(OUTBOX_SENT_EVENT, onSent);
    return () => window.removeEventListener(OUTBOX_SENT_EVENT, onSent);
  }, []);

  const inbox = state.kind === "ok" ? state.inbox : null;
  const setCounts = (counts: InboxCounts) => {
    setState((s) => (s.kind === "ok" ? { kind: "ok", inbox: { ...s.inbox, counts } } : s));
    onCountsRef.current(counts);
  };
  const setMessages = (f: (ms: InboxMessage[]) => InboxMessage[]) =>
    setState((s) => (s.kind === "ok" ? { kind: "ok", inbox: { ...s.inbox, messages: f(s.inbox.messages) } } : s));

  const openMessage = (m: InboxMessage) => {
    setActionError(null);
    setOpened({ ...m, read: online || m.read });
    if (m.read || !online) return; // offline: it stays bold (no device-only state)
    setMessages((ms) => withRead(ms, m.box, m.id, true));
    void markMessageRead({ box: m.box, id: m.id }, true)
      .then((r) => (r.ok ? setCounts(r.data) : void loadRef.current()))
      .catch(() => void loadRef.current());
  };

  const backToList = () => {
    setOpened(null);
    setActionError(null);
    void load();
  };

  const runTop = async (action: TopAction) => {
    if (!opened) return;
    setBusy(true);
    setActionError(null);
    try {
      const r =
        action === "archive" ? await archiveMessage(ref(opened)) : action === "unread" ? await markMessageRead(ref(opened), false) : await deleteMessage(ref(opened));
      if (!r.ok) return setActionError(r.error);
      setCounts(r.data);
      backToList();
    } catch {
      setActionError(SERVER_DOWN);
    } finally {
      setBusy(false);
    }
  };

  /** Delete on a waiting request: the Decline went through; now the message goes (the reply stays
   *  shown until Done). Queued (the connection dropped meanwhile): the Decline is sent later and the
   *  message stays, declined. */
  const deleteAfterDecline = async (ref: MessageRef, queued: boolean) => {
    if (queued) return;
    onServerChangedRef.current();
    try {
      const r = await deleteMessage(ref);
      if (r.ok) setCounts(r.data);
      else setActionError(r.error);
    } catch {
      setActionError(SERVER_DOWN);
    }
  };

  const openedMessage = opened && (inbox?.messages.find((m) => m.box === opened.box && m.id === opened.id) ?? opened);
  const list = inbox ? messagesIn(inbox.messages, tab, archiveView) : [];

  return (
    <Dialog title="Inbox" onClose={onClose}>
      {opened && openedMessage ? (
        <OpenedMessage
          key={`${opened.box}:${opened.id}`}
          message={openedMessage}
          settings={settings}
          now={now}
          name={openedMessage.box === "bookings" ? local.byId.get(openedMessage.booking.patientId)?.name : undefined}
          phone={openedMessage.box === "bookings" ? local.byId.get(openedMessage.booking.patientId)?.phone : undefined}
          decidedHere={openedMessage.box === "bookings" ? decidedHere.get(openedMessage.booking.appointmentId) : undefined}
          busy={busy}
          error={actionError}
          onBack={backToList}
          onTop={(a) => void runTop(a)}
          onNoticeAnswered={() => {
            backToList(); // reloads: the row shows the outcome word
            onServerChangedRef.current();
          }}
          onDecided={(queued) => {
            if (queued) return; // it waits on this device: nothing changed on the server yet
            void load();
            onServerChangedRef.current();
          }}
          onDeclinedToDelete={(queued) => void deleteAfterDecline(ref(opened), queued)}
          onCloseInbox={onClose}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {archiveView ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setArchiveView(false)}
                aria-label="Back to Inbox"
                title="Back to Inbox"
                className="-ms-2 flex h-9 w-9 items-center justify-center rounded-full text-2xl leading-none text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                ‹
              </button>
              <InboxTabs value={tab} counts={inbox?.counts ?? null} onChange={setTab} className="flex-1" />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <InboxTabs value={tab} counts={inbox?.counts ?? null} onChange={setTab} className="flex-1" />
              <button
                type="button"
                onClick={() => setArchiveView(true)}
                aria-label="Show Archive"
                title="Archive"
                className="-me-1 flex h-9 w-9 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <ArchiveIcon />
              </button>
            </div>
          )}

          <div id="inbox-tab-panel" role="tabpanel" aria-labelledby={`inbox-tab-${tab}`} className="flex flex-col gap-1">
            {archiveView && (
              <p className="text-xs italic text-zinc-400 dark:text-zinc-500">Archive · saved for {settings.inbox.archiveKeepDays} days</p>
            )}
            {state.kind === "loading" && <p className="py-2 text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>}
            {state.kind === "error" && (
              <p role="alert" className="py-2 text-sm text-zinc-600 dark:text-zinc-400">
                {state.message}
              </p>
            )}
            {actionError && !opened && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-300">
                {actionError}
              </p>
            )}
            {inbox && list.length === 0 && (
              <p className="py-2 text-sm text-zinc-500 dark:text-zinc-400">{archiveView ? "Nothing in the archive" : "Nothing new"}</p>
            )}
            {list.length > 0 && (
              <ul className="flex flex-col">
                {list.map((m) => (
                  <MessageRow
                    key={`${m.box}:${m.id}`}
                    message={m}
                    now={now}
                    timeZone={settings.timeZone}
                    locale={settings.formatLocale}
                    decidedHere={m.box === "bookings" ? decidedHere.get(m.booking.appointmentId) : undefined}
                    onOpen={() => openMessage(m)}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
