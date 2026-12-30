"use client";
/**
 * The Inbox page (M2-H; look: redesign 2).
 *  - Computers: the list | the open message ("No message selected" when none), next to the app's sidebar.
 *  - Phone: one part at a time: the list, then a tapped message with "‹" back (the browser's Back too).
 * Over the list: General | Bookings, and the Archive (one folder for both) as a button next to the title,
 * which stays pressed while the Archive shows. A row: swipe (touch) or ⋯ (mouse) for Archive / Delete
 * without opening it; the open message has the same as icons at its top.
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
import { BackButton, IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FitLine } from "@/components/ui/fit-line";
import { Icon } from "@/components/ui/icons";
import { ListDetail } from "@/components/ui/list-detail";
import { useSearchParams } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { MessageRow } from "@/components/inbox/message-row";
import { menuItems } from "@/components/inbox/more-menu";
import { OpenedMessage } from "@/components/inbox/opened-message";
import { ViewTabs } from "@/components/inbox/view-tabs";
import { useInboxCounts, useSetInboxCounts } from "@/components/inbox/inbox-count";
import { useConnection } from "@/components/offline/connection";
import { useOutbox } from "@/components/offline/outbox";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { INBOX_QUERY, SETTINGS_FROM, inboxRoute, parseInboxOpen, settingsBackPath, settingsFrom, type InboxView } from "@/lib/app-routes";
import { waitingDecisions } from "@/lib/booking/waiting";
import type { CalendarSettings } from "@/lib/calendar/types";
import { withRead } from "@/lib/inbox/summary";
import { groupMessages } from "@/lib/inbox/list";
import type { NoticeTextOptions } from "@/lib/schedule/notice-text";
import type { Inbox, InboxBox, InboxCounts, InboxMessage, MessageRef } from "@/lib/inbox/types";
import { defaultView, menuActions, messagesInView, parseView, type MenuAction } from "@/lib/inbox/view";
import { withOfflineCopy } from "@/lib/offline/copy";
import { OUTBOX_SENT_EVENT } from "@/lib/offline/types";
import { archiveMessage, deleteMessage, listInbox, markMessageRead } from "@/server/inbox/actions";
import { useT } from "@/lib/i18n/client";

type State = { kind: "loading" } | { kind: "ok"; inbox: Inbox } | { kind: "error"; message: string };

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
  /** The box the Archive button goes back to. */
  const [box, setBox] = useState<InboxBox>(() => (addr.view === "bookings" || addr.view === "schedule" ? addr.view : fallbackView));
  const openRef = parseInboxOpen(addr.open);
  const openKey = openRef ? keyOf(openRef) : null;

  const t = useT();
  const I = t.inbox;
  const SERVER_DOWN = I.serverDown;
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
        setState((s) => (s.kind === "ok" ? s : { kind: "error", message: res.offline ? t.offline.notSavedOffline : res.error }));
        return;
      }
      setState({ kind: "ok", inbox: res.data });
      // A saved copy's counts may be old: only fresh ones go to the header.
      if (res.savedAt === null) setHeaderCounts(res.data.counts);
      else reportCopy(res.savedAt);
    } catch {
      if (seq === loadSeq.current) setState((s) => (s.kind === "ok" ? s : { kind: "error", message: I.loadFailed }));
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
  /** Closed here: go Back in the history once the list has faded in (React wouldn't fade it during a Back). */
  const backWhenClosed = useRef(false);
  useEffect(() => {
    const onPop = () => {
      if (backWhenClosed.current) return void (backWhenClosed.current = false); // our own: the list is already here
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
    startTransition(() => setAddr({ view, open: keyOf(m) })); // a transition: it fades in
    if (openKey) window.history.replaceState(null, "", url);
    else {
      window.history.pushState(null, "", url);
      pushedOpen.current = true;
    }
  };

  useEffect(() => {
    if (!addr.open && backWhenClosed.current) window.history.back();
  }, [addr.open]);

  /** Back to the list (phone) / nothing open (wide). The list reloads. */
  const closeMessage = () => {
    setActionError(null);
    setDeleteOnOpen(null);
    if (openKey) {
      startTransition(() => setAddr({ view, open: null }));
      if (pushedOpen.current) {
        pushedOpen.current = false;
        backWhenClosed.current = true;
      } else window.history.replaceState(null, "", route(view));
    }
    void loadRef.current();
  };

  const switchView = (v: InboxView) => {
    setActionError(null);
    setDeleteOnOpen(null);
    pushedOpen.current = false;
    if (v !== "archive") setBox(v);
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

  const text: NoticeTextOptions = { timeZone: settings.timeZone, locale: settings.formatLocale, now, maxGroups: settings.schedule.noticeTextMaxGroups, texts: t.notices };
  const groups = groupMessages(list, view, now, { formatLocale: settings.formatLocale, timeZone: settings.timeZone }, I.groups);
  const archive = view === "archive";
  const patientOf = (m: InboxMessage) => (m.box === "bookings" ? local.byId.get(m.booking.patientId) : undefined);
  const decisionOf = (m: InboxMessage) => (m.box === "bookings" ? decidedHere.get(m.booking.appointmentId) : undefined);

  const listPane = (
    <section aria-label={I.messages} className="mx-auto flex w-full max-w-2xl flex-col gap-3.5 lg:max-w-none">
      {/* Its own screen, like Account Settings (user 2026-12-22): on phones a round back button to the page
          it was opened from; computers have the sidebar. */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="me-auto lg:hidden">
          <BackButton href={settingsBackPath(from)} label={t.common.back} />
        </span>
        <IconButton
          label={I.boxes.archive}
          size="large"
          tone={archive ? "filled" : "neutral"}
          aria-pressed={archive}
          onClick={() => switchView(archive ? box : "archive")}
          className="lg:order-last"
        >
          <Icon name="archive" />
        </IconButton>
        <div className="min-w-0 basis-full px-1 lg:flex-1 lg:basis-0 lg:px-0">
          <FitLine className="text-large-title text-ink">{archive ? I.boxes.archive : I.title}</FitLine>
        </div>
      </div>
      {view === "archive" ? (
        <p className="flex items-center gap-1.5 px-1 text-footnote text-ink-2">
          <Icon name="clock" size={15} />
          {I.archiveKept(settings.inbox.archiveKeepDays)}
        </p>
      ) : (
        <ViewTabs value={view} counts={counts} onChange={switchView} panelId={LIST_ID} />
      )}
      <div id={LIST_ID} role="tabpanel" aria-label={I.boxes[view]} className="flex flex-col gap-3.5">
        {state.kind === "loading" && <p className="px-1 text-subhead text-ink-2">{t.common.loading}</p>}
        {state.kind === "error" && (
          <p role="alert" className="px-1 text-subhead text-ink-2">
            {state.message}
          </p>
        )}
        {actionError && !opened && (
          <p role="alert" className="px-1 text-subhead text-danger">
            {actionError}
          </p>
        )}
        {inbox && list.length === 0 && (
          <Card>
            <EmptyState icon={<Icon name={archive ? "archive" : "inbox"} />} title={archive ? I.emptyArchive : I.empty} />
          </Card>
        )}
        {groups.map((g) => (
          <section key={g.key} className="flex flex-col gap-1.5">
            <h2 className="px-1 text-footnote font-semibold tracking-[0.02em] text-ink-2">{g.name}</h2>
            <Card>
              <ul className="flex flex-col">
                {g.messages.map((m) => {
                  const waiting = waitingOf(m);
                  return (
                    <MessageRow
                      key={keyOf(m)}
                      message={m}
                      text={text}
                      name={patientOf(m)?.name}
                      decidedHere={decisionOf(m)}
                      selected={openKey === keyOf(m)}
                      boxLabel={archive}
                      onOpen={() => openMessage(m)}
                      menu={{ items: menuItems(menuActions(m, waiting), I.menu), disabled: busy, onChoose: (a) => chooseFromRow(m, a, waiting) }}
                    />
                  );
                })}
              </ul>
            </Card>
          </section>
        ))}
      </div>
    </section>
  );

  return (
    <ListDetail id={openKey ?? "none"} open={openKey !== null} list={listPane} wide>
      {/* The open message: on the phone instead of the list; on computers next to it. */}
      <section aria-label={I.message} className="mx-auto flex w-full max-w-2xl flex-col lg:mx-0">
        {opened ? (
          <OpenedMessage
            key={keyOf(opened)}
            message={opened}
            settings={settings}
            now={now}
            name={patientOf(opened)?.name}
            phone={patientOf(opened)?.phone}
            decidedHere={decisionOf(opened)}
            busy={busy}
            error={actionError}
            startDelete={deleteOnOpen === keyOf(opened)}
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
          />
        ) : (
          <div className="flex flex-col gap-3.5">
            {openKey && (
              <IconButton label={I.back} size="large" onClick={closeMessage} className="lg:hidden">
                <span className="flex -translate-x-px rtl:translate-x-px">
                  <Icon name="back" weight={2.2} />
                </span>
              </IconButton>
            )}
            <Card>
              <EmptyState
                icon={<Icon name="inbox" />}
                title={missing ? I.gone : state.kind === "loading" && openKey ? t.common.loading : I.noneSelected}
              />
            </Card>
          </div>
        )}
      </section>
    </ListDetail>
  );
}
