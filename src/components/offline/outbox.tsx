"use client";
/**
 * Offline changes (O2): the changes waiting on the device, sent by themselves when back online.
 * Owner: o2-engine. Contract: docs/o2-contract.md.
 *
 * send(change, label):
 *  - online and nothing waiting: sent now (within offline.serverTimeoutMs). The server saved it →
 *    "sent"; it answered with an error → "failed" (nothing kept); it couldn't be reached → queued.
 *  - offline, or changes already waiting (they keep their order): queued.
 * The waiting list (src/lib/offline/outbox-store.ts) is sent oldest first, one at a time: at start,
 * when the connection comes back, right after something is queued, and every offline.outboxRetrySec
 * while changes wait. One tab sends at a time (navigator.locks); the other tabs hear about it
 * (BroadcastChannel) and update their lists. After changes were sent (or refused) the page reloads
 * its data (router.refresh) and OUTBOX_SENT_EVENT tells the screens.
 */
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { SERVER_EVENT, type ServerEventDetail } from "@/lib/offline/copy";
import { broadcast, rememberOutbox, type OutboxBroadcast } from "@/lib/offline/outbox-logout";
import { attempt, enqueue, newItem, runQueue, type Sender } from "@/lib/offline/outbox-run";
import { sendChange } from "@/lib/offline/outbox-send";
import { listFailures, listItems, removeFailure } from "@/lib/offline/outbox-store";
import {
  OUTBOX_SENT_EVENT,
  type OfflineSettings,
  type OutboxFailure,
  type OutboxItem,
  type OutboxSentDetail,
  type OutboxState,
  type SendOutcome,
} from "@/lib/offline/types";
import { useConnection } from "./connection";

const send: Sender = (change) => sendChange(change);
const NO_ITEMS: OutboxItem[] = [];
const NO_FAILURES: OutboxFailure[] = [];

/** Outside the provider: sends straight away, never queues. */
const direct: OutboxState = {
  waiting: NO_ITEMS,
  failures: NO_FAILURES,
  waitingCount: 0,
  send: async (change) => {
    const r = await sendChange(change);
    return r.ok ? { status: "sent", data: r.data } : { status: "failed", error: r.error };
  },
  reportWaiting: () => {},
  dismissFailure: () => {},
};

const OutboxContext = createContext<OutboxState>(direct);

/** Goes inside ConnectionProvider in the (app) layout. */
export function OutboxProvider({ children, userId, settings }: { children: ReactNode; userId: string; settings: OfflineSettings }) {
  const { outboxDbName: dbName, outboxRetrySec, serverTimeoutMs } = settings;
  const { online } = useConnection();
  const router = useRouter();
  const t = useT();

  const [waiting, setWaiting] = useState<OutboxItem[]>(NO_ITEMS);
  const [failures, setFailures] = useState<OutboxFailure[]>(NO_FAILURES);
  const [reported, setReported] = useState<Record<string, number>>({});
  // For the callbacks (they must keep their identity): the latest values.
  const onlineRef = useRef(online);
  const waitingRef = useRef<OutboxItem[]>(NO_ITEMS);
  /** The first read of the list: send() waits for it, so a new change never jumps ahead of old ones. */
  const loaded = useRef<Promise<void> | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    onlineRef.current = online;
  }, [online]);

  /** Reads the lists from the device (same array kept while nothing changed). */
  const reload = useCallback(async () => {
    const [items, fails] = await Promise.all([listItems(dbName, userId), listFailures(dbName, userId)]);
    waitingRef.current = sameItems(waitingRef.current, items) ? waitingRef.current : items;
    setWaiting(waitingRef.current.length === 0 ? NO_ITEMS : waitingRef.current);
    setFailures((prev) => (sameFailures(prev, fails) ? prev : fails.length === 0 ? NO_FAILURES : fails));
  }, [dbName, userId]);

  /** Tells this tab's screens (and the server-made parts of the page) that changes were sent. */
  const announceHere = useCallback(
    (items: OutboxItem[]) => {
      router.refresh();
      window.dispatchEvent(new CustomEvent<OutboxSentDetail>(OUTBOX_SENT_EVENT, { detail: { items } }));
    },
    [router],
  );

  const tellTabs = useCallback(
    (message: OutboxBroadcast) => {
      // Through this tab's own channel: delivered to the other tabs, not back to this one.
      if (channel.current) channel.current.postMessage(message);
      else broadcast(dbName, message);
    },
    [dbName],
  );

  // Sending the waiting list. A call while it runs asks for one more run afterwards.
  const running = useRef(false);
  const again = useRef(false);
  const run = useCallback(async () => {
    if (!onlineRef.current) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    try {
      do {
        again.current = false;
        await asTheOnlySender(`${dbName}|${userId}`, async () => {
          const r = await runQueue({ dbName, userId, send, timeoutMs: serverTimeoutMs });
          if (r.unreachable) tellServer(false);
          else if (r.sent.length + r.failed.length > 0) tellServer(true);
          const done = [...r.sent, ...r.failed.map((f) => f.item)];
          if (done.length > 0) {
            announceHere(done);
            tellTabs({ type: "sent", userId, items: done });
          }
        });
        await reload();
      } while (again.current && onlineRef.current);
    } finally {
      running.current = false;
    }
  }, [dbName, userId, serverTimeoutMs, reload, announceHere, tellTabs]);

  // Start: remember who this is (for logout outside the frame), read the lists, hear the other tabs.
  useEffect(() => {
    rememberOutbox(dbName, userId);
    loaded.current = reload();
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(dbName);
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<OutboxBroadcast>) => {
      if (e.data?.userId !== userId) return;
      void reload();
      if (e.data.type === "sent") announceHere(e.data.items);
    };
    return () => {
      ch.close();
      channel.current = null;
    };
  }, [dbName, userId, reload, announceHere]);

  // Online (at start, and whenever the connection comes back): send what waits.
  useEffect(() => {
    if (!online) return;
    void (async () => {
      await loaded.current;
      await run();
    })();
  }, [online, run]);

  // While changes wait and the app is online: try again every outboxRetrySec (the server may have
  // been down, or another tab was sending).
  const hasWaiting = waiting.length > 0;
  useEffect(() => {
    if (!online || !hasWaiting) return;
    const timer = setInterval(() => void run(), outboxRetrySec * 1000);
    return () => clearInterval(timer);
  }, [online, hasWaiting, outboxRetrySec, run]);

  const queue = useCallback(
    async (item: OutboxItem): Promise<boolean> => {
      if (!(await enqueue(dbName, userId, item))) return false;
      await reload();
      tellTabs({ type: "changed", userId });
      void run();
      return true;
    },
    [dbName, userId, reload, tellTabs, run],
  );

  const sendOne = useCallback(
    async (change: Parameters<OutboxState["send"]>[0], label: string): Promise<SendOutcome<unknown>> => {
      await loaded.current;
      if (onlineRef.current && waitingRef.current.length === 0) {
        const a = await attempt(change, send, serverTimeoutMs);
        if (a.kind === "ok") {
          tellServer(true);
          return { status: "sent", data: a.data };
        }
        if (a.kind === "refused") {
          tellServer(true);
          return { status: "failed", error: a.error };
        }
        tellServer(false); // no network / server down: the bar shows Offline; the change waits
      }
      return (await queue(newItem(change, label))) ? { status: "queued" } : { status: "failed", error: t.offline.notSavedOffline };
    },
    [serverTimeoutMs, queue, t],
  );

  const reportWaiting = useCallback((source: string, count: number) => {
    setReported((prev) => {
      if ((prev[source] ?? 0) === count) return prev;
      const next = { ...prev };
      if (count > 0) next[source] = count;
      else delete next[source];
      return next;
    });
  }, []);

  const dismissFailure = useCallback(
    (itemId: string) => {
      setFailures((prev) => prev.filter((f) => f.item.id !== itemId));
      void (async () => {
        await removeFailure(dbName, itemId);
        tellTabs({ type: "changed", userId });
      })();
    },
    [dbName, userId, tellTabs],
  );

  const waitingCount = waiting.length + Object.values(reported).reduce((a, b) => a + b, 0);
  const value = useMemo<OutboxState>(
    () => ({ waiting, failures, waitingCount, send: sendOne as OutboxState["send"], reportWaiting, dismissFailure }),
    [waiting, failures, waitingCount, sendOne, reportWaiting, dismissFailure],
  );
  return <OutboxContext.Provider value={value}>{children}</OutboxContext.Provider>;
}

/** Any client component: { waiting, failures, waitingCount, send, reportWaiting, dismissFailure }. */
export function useOutbox(): OutboxState {
  return useContext(OutboxContext);
}

/** The connection state (bar) hears whether the server answered. */
function tellServer(ok: boolean) {
  window.dispatchEvent(new CustomEvent<ServerEventDetail>(SERVER_EVENT, { detail: { ok } }));
}

/** Runs `work` unless another tab of this browser is sending already (then skips: that tab sends). */
async function asTheOnlySender(name: string, work: () => Promise<void>): Promise<void> {
  if (typeof navigator === "undefined" || !navigator.locks) return work();
  await navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
    if (lock) await work();
  });
}

function sameItems(a: OutboxItem[], b: OutboxItem[]): boolean {
  return a.length === b.length && a.every((x, i) => x.id === b[i].id);
}

function sameFailures(a: OutboxFailure[], b: OutboxFailure[]): boolean {
  return a.length === b.length && a.every((x, i) => x.item.id === b[i].item.id);
}
