"use client";
/**
 * The Inbox's unread counts for the whole (app) frame (M2-H): the header icon's red circle and the
 * app badge read them (useInboxCounts), the Inbox page reports fresh ones after every load and
 * change (useSetInboxCounts), so the header follows at once.
 *
 * Starts from the layout's server inboxCounts(). A page's report is kept only while the layout's
 * counts are the ones it was reported against: a newer layout value (a refresh, a navigation with
 * new numbers) wins again.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { InboxCounts } from "@/lib/inbox/types";

const NONE: InboxCounts = { schedule: 0, bookings: 0 };

const CountsContext = createContext<InboxCounts>(NONE);
const SetCountsContext = createContext<(c: InboxCounts) => void>(() => {});

const same = (a: InboxCounts, b: InboxCounts) => a.schedule === b.schedule && a.bookings === b.bookings;

export function InboxCountProvider({ counts: fromServer, children }: { counts: InboxCounts; children: React.ReactNode }) {
  const [reported, setReported] = useState<{ base: InboxCounts; counts: InboxCounts } | null>(null);
  const current = reported && same(reported.base, fromServer) ? reported.counts : fromServer;

  // The layout's counts as of now, so a report from an older render's callback is matched correctly.
  const fromServerRef = useRef(fromServer);
  useEffect(() => {
    fromServerRef.current = fromServer;
  });
  const set = useCallback((c: InboxCounts) => setReported({ base: fromServerRef.current, counts: c }), []);

  return (
    <SetCountsContext.Provider value={set}>
      <CountsContext.Provider value={current}>{children}</CountsContext.Provider>
    </SetCountsContext.Provider>
  );
}

/** Unread messages in the inbox per box (the red count = schedule + bookings). */
export function useInboxCounts(): InboxCounts {
  return useContext(CountsContext);
}

/** Report fresh counts (after a load or a change on the Inbox page). Stable across renders. */
export function useSetInboxCounts(): (c: InboxCounts) => void {
  return useContext(SetCountsContext);
}
