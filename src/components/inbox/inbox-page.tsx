"use client";
/**
 * The Inbox page (M2-H redesign), like Gmail.
 *  - Wide screens (md and up): a side bar (Schedule n, Bookings n, Archive at the bottom) | the list
 *    | the open message ("No message selected" when none).
 *  - Phone: one part at a time: the list with Schedule | Bookings | Archive at the top, then a tapped
 *    message with "‹" back (the browser's Back too).
 * Every row has a "⋯" (More) menu (Archive / Mark as Unread / Delete) that works without opening the
 * message; the open message has the same menu at its top right. Archive = one folder for both boxes.
 *
 * The address says what is shown: `view` and `open` (lib/app-routes.ts). The page keeps them in its
 * own state, starting from the address read with useSearchParams (an offline copy of the page is
 * saved by path only, so the server's props can't know them), and writes them back with the browser's
 * own history methods (no trip to the server, works offline): opening a message adds `open` (a new
 * history entry, so Back closes it); switching views replaces `view`. Back / Forward read it again.
 *
 * No router.refresh() here: the page's address gains `open` through pushState, and a refresh then
 * fetches the page under a new key and remounts it, which would drop an open message's state (e.g.
 * the WhatsApp reply step after Approve / Decline). The list reload gives the header its fresh
 * counts; other pages load fresh data when they are opened.
 *
 * Data loads in the browser: listInbox() through the device copy (O1), after each change too; only
 * the newest load writes. Fresh counts go to the header (useSetInboxCounts). Opening an unread
 * message marks it read (online only: offline it stays bold, no device-only state).
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MessageRow } from "@/components/inbox/message-row";
import { menuItems } from "@/components/inbox/more-menu";
import { OpenedMessage } from "@/components/inbox/opened-message";
import { InboxSidebar, ViewTabs } from "@/components/inbox/view-tabs";
import { useInboxCounts, useSetInboxCounts } from "@/components/inbox/inbox-count";
import { useConnection } from "@/components/offline/connection";
import { useOutbox } from "@/components/offline/outbox";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { INBOX_QUERY, SETTINGS_FROM, inboxRoute, parseInboxOpen, settingsBackPath, settingsFrom, type InboxView } from "@/lib/app-routes";
import { waitingDecisions } from "@/lib/booking/waiting";
import type { CalendarSettings } from "@/lib/calendar/types";
import { withRead } from "@/lib/inbox/summary";
import type { Inbox, InboxCounts, InboxMessage, MessageRef } from "@/lib/inbox/types";
import { defaultView, menuActions, messagesInView, parseView, type MenuAction } from "@/lib/inbox/view";
import { withOfflineCopy } from "@/lib/offline/copy";
import { OUTBOX_SENT_EVENT } from "@/lib/offline/types";
import { archiveMessage, deleteMessage, listInbox, markMessageRead } from "@/server/inbox/actions";

type State = { kind: "loading" } | { kind: "ok"; inbox: Inbox } | { kind: "error"; message: string };

const SERVER_DOWN = "Couldn't reach the server. Please try again.";
const LIST_ID = "inbox-list";

const keyOf = (r: MessageRef) => `${r.box}.${r.id}`;
const refOf = (m: InboxMessage): MessageRef => ({ box: m.box, id: m.id });

export function InboxPage({ settings, userId, now }: { settings: CalendarSettings; userId: string; now: string }) {
  const local = useLocalPatients(settings, userId);
  const { online, reportCopy } = useConnection();
  const { waiting: outbox } = useOutbox();
  const decidedHere = waitingDecisions(outbox);
  const setHeaderCounts = useSetInboxCounts();

  // What the address asks for. No view: picked once from the counts the page came with (it must not
  // jump while messages are read).
  // The page's own state is the truth; it starts from the address (read on the client, so the
  // offline copy saved by path opens the right view / message) and writes it back with the
  // browser's history methods. Back / Forward (popstate) read the address again.
  const params = useSearchParams();
  const headerCounts = useInboxCounts();
  const [fallbackView] = useState(() => defaultView(headerCounts));
  /** The page the Inbox was opened from: "‹ Back" goes there; kept in every address written here. */
  const [from] = useState(() => settingsFrom(params.get(SETTINGS_FROM) ?? undefined));
  const route = (v: InboxView, o?: MessageRef) => inboxRoute(v, o, from);
  const [addr, setAddr] = useState(() => ({ view: parseView(params.get(INBOX_QUERY.view)), open: params.get(INBOX_QUERY.open) }));
  const view: InboxView = addr.view ?? fallbackView;
  const openRef = parseInboxOpen(addr.open);
  const openKey = openRef ? keyOf(openRef) : null;

  const [state, setState] = useState<State>({ kind: "loading" });
  /** The message as it was when opened: still shown while a reload no longer has it (the Decline
   *  reply after Delete, until Done). */
  const [snapshot, setSnapshot] = useState<InboxMessage | null>(null);
  /** Opened by a row's Delete on a waiting request: its "Decline it?" shows at once. */
  const [deleteOnOpen, setDeleteOnOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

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
      // A saved copy's counts may be old: only fresh ones go to the header.
      if (res.savedAt === null) setHeaderCounts(res.data.counts);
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
    setHeaderCounts(counts);
  };
  const setMessages = (f: (ms: InboxMessage[]) => InboxMessage[]) =>
    setState((s) => (s.kind === "ok" ? { kind: "ok", inbox: { ...s.inbox, messages: f(s.inbox.messages) } } : s));

  const fresh = openRef ? inbox?.messages.find((m) => m.box === openRef.box && m.id === openRef.id) : undefined;
  const opened = fresh ?? (snapshot && openKey === keyOf(snapshot) ? snapshot : null);

  // Opening an unread message marks it read: online only, once per opening (by a tap, Back /
  // Forward, or an address that names it).
  const markedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!openKey) markedFor.current = null;
    if (!fresh || !openKey || fresh.read || !online || markedFor.current === openKey) return;
    markedFor.current = openKey;
    setMessages((ms) => withRead(ms, fresh.box, fresh.id, true));
    void markMessageRead(refOf(fresh), true)
      .then((r) => (r.ok ? setCounts(r.data) : void loadRef.current()))
      .catch(() => void loadRef.current());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the open message or the connection changes
  }, [openKey, fresh?.read, online]);

  // ----- The address -----
  /** Whether this page added the `open` history entry (then closing goes Back to the list). */
  const pushedOpen = useRef(false);
  useEffect(() => {
    const onPop = () => {
      pushedOpen.current = false;
      const q = new URLSearchParams(window.location.search);
      setAddr({ view: parseView(q.get(INBOX_QUERY.view)), open: q.get(INBOX_QUERY.open) });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openMessage = (m: InboxMessage, startDelete = false) => {
    setActionError(null);
    setSnapshot(m);
    setDeleteOnOpen(startDelete ? keyOf(m) : null);
    const url = route(view, refOf(m));
    setAddr({ view, open: keyOf(m) });
    if (openKey) window.history.replaceState(null, "", url);
    else {
      window.history.pushState(null, "", url);
      pushedOpen.current = true;
    }
  };

  /** Back to the list (phone) / nothing open (wide). The list reloads. */
  const closeMessage = () => {
    setActionError(null);
    setDeleteOnOpen(null);
    if (openKey) {
      setAddr({ view, open: null });
      if (pushedOpen.current) {
        pushedOpen.current = false;
        window.history.back();
      } else window.history.replaceState(null, "", route(view));
    }
    void loadRef.current();
  };

  const switchView = (v: InboxView) => {
    setActionError(null);
    setDeleteOnOpen(null);
    pushedOpen.current = false;
    setAddr({ view: v, open: null });
    window.history.replaceState(null, "", route(v));
  };

  // ----- Actions -----
  const runAction = async (m: InboxMessage, action: MenuAction) => {
    setBusy(true);
    setActionError(null);
    try {
      const r = action === "archive" ? await archiveMessage(refOf(m)) : action === "unread" ? await markMessageRead(refOf(m), false) : await deleteMessage(refOf(m));
      if (!r.ok) return setActionError(r.error);
      setCounts(r.data);
      if (openKey === keyOf(m)) closeMessage();
      else void loadRef.current();
    } catch {
      setActionError(SERVER_DOWN);
    } finally {
      setBusy(false);
    }
  };

  /** A row's menu. Delete on a waiting request opens it with "Decline it?" (the Decline and its
   *  WhatsApp reply need the room). */
  const chooseFromRow = (m: InboxMessage, action: MenuAction, waiting: boolean) => {
    if (action === "delete" && waiting) openMessage(m, true);
    else void runAction(m, action);
  };

  /** Delete on a waiting request: the Decline went through; now the message goes (the reply stays
   *  shown until Done). Queued (the connection dropped meanwhile): the Decline is sent later and the
   *  message stays, declined. */
  const deleteAfterDecline = async (r: MessageRef, queued: boolean) => {
    if (queued) return;
    try {
      const res = await deleteMessage(r);
      if (res.ok) setCounts(res.data);
      else setActionError(res.error);
    } catch {
      setActionError(SERVER_DOWN);
    }
  };

  const waitingOf = (m: InboxMessage) => m.waiting && !(m.box === "bookings" && decidedHere.get(m.booking.appointmentId));
  const list = inbox ? messagesInView(inbox.messages, view) : [];
  const counts = inbox?.counts ?? null;
  const missing = openKey && !opened && inbox !== null;

  return (
    <div className="flex flex-1 flex-col gap-4">
    {/* Its own screen, like Account Settings (user 2026-12-22): "‹ Back" to the page it was opened
        from, and the title. On the phone, an open message has its own "‹" back to the list instead. */}
    <div className={`flex-col gap-2 ${openKey ? "hidden md:flex" : "flex"}`}>
      <Link
        href={settingsBackPath(from)}
        className="flex items-center gap-1 self-start text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        <span aria-hidden className="text-lg leading-none">‹</span> Back
      </Link>
      <h1 className="text-xl font-semibold">Inbox</h1>
    </div>
    <div className="flex flex-1 flex-col gap-4 md:grid md:grid-cols-[11rem_minmax(0,22rem)_minmax(0,1fr)] md:items-start md:gap-6">
      <InboxSidebar value={view} counts={counts} onChange={switchView} className="hidden md:sticky md:top-4 md:flex" />

      {/* The list: on the phone only while no message is open. */}
      <section aria-label="Messages" className={`flex flex-col gap-3 ${openKey ? "hidden md:flex" : ""}`}>
        <ViewTabs value={view} counts={counts} onChange={switchView} panelId={LIST_ID} className="md:hidden" />
        <div id={LIST_ID} role="tabpanel" aria-label={view === "archive" ? "Archive" : view === "bookings" ? "Bookings" : "Schedule"} className="flex flex-col gap-1">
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
            <p className="py-2 text-sm text-zinc-500 dark:text-zinc-400">{view === "archive" ? "Nothing in the archive" : "Nothing new"}</p>
          )}
          {list.length > 0 && (
            <ul className="flex flex-col">
              {list.map((m) => {
                const waiting = waitingOf(m);
                return (
                  <MessageRow
                    key={keyOf(m)}
                    message={m}
                    now={now}
                    timeZone={settings.timeZone}
                    locale={settings.formatLocale}
                    decidedHere={m.box === "bookings" ? decidedHere.get(m.booking.appointmentId) : undefined}
                    selected={openKey === keyOf(m)}
                    boxLabel={view === "archive"}
                    onOpen={() => openMessage(m)}
                    menu={{ items: menuItems(menuActions(m, waiting)), disabled: busy, onChoose: (a) => chooseFromRow(m, a, waiting) }}
                  />
                );
              })}
            </ul>
          )}
          {view === "archive" && <p className="pt-1 text-xs italic text-zinc-400 dark:text-zinc-500">Archive · saved for {settings.inbox.archiveKeepDays} days</p>}
        </div>
      </section>

      {/* The open message: on the phone instead of the list; wide, next to it. */}
      <section aria-label="Message" className={`flex-col md:sticky md:top-4 md:flex ${openKey ? "flex" : "hidden"}`}>
        {opened ? (
          <OpenedMessage
            key={keyOf(opened)}
            message={opened}
            settings={settings}
            now={now}
            name={opened.box === "bookings" ? local.byId.get(opened.booking.patientId)?.name : undefined}
            phone={opened.box === "bookings" ? local.byId.get(opened.booking.patientId)?.phone : undefined}
            decidedHere={opened.box === "bookings" ? decidedHere.get(opened.booking.appointmentId) : undefined}
            busy={busy}
            error={actionError}
            startDelete={deleteOnOpen === keyOf(opened)}
            backClassName="md:hidden"
            onBack={closeMessage}
            onTop={(a) => void runAction(opened, a)}
            onNoticeAnswered={() => {
              closeMessage(); // the list reloads: the row shows its new state
            }}
            onDecided={(queued) => {
              if (queued) return; // it waits on this device: nothing changed on the server yet
              void loadRef.current();
            }}
            onDeclinedToDelete={(queued) => void deleteAfterDecline(refOf(opened), queued)}
            onCloseInbox={() => {}}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {openKey && (
              <button
                type="button"
                onClick={closeMessage}
                aria-label="Back to Inbox"
                title="Back to Inbox"
                className="-ms-2 flex h-9 w-9 items-center justify-center rounded-full text-2xl leading-none text-zinc-600 hover:bg-zinc-100 md:hidden dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                ‹
              </button>
            )}
            <p className="py-2 text-sm text-zinc-500 dark:text-zinc-400">
              {missing ? "This message is no longer here." : state.kind === "loading" && openKey ? "Loading…" : "No message selected"}
            </p>
          </div>
        )}
      </section>
    </div>
    </div>
  );
}
