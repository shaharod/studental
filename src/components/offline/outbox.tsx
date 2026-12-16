"use client";
/**
 * Offline changes (O2): the changes waiting on the device, sent by themselves when back online.
 * Owner: o2-engine. Contract: docs/o2-contract.md. STAND-IN: sends straight away, never queues
 * (o2-engine replaces the bodies; the exports and their shapes stay).
 */
import { createContext, useContext, type ReactNode } from "react";
import { sendChange } from "@/lib/offline/outbox-send";
import type { OfflineSettings, OutboxState } from "@/lib/offline/types";

const standIn: OutboxState = {
  waiting: [],
  failures: [],
  waitingCount: 0,
  send: async (change) => {
    const r = await sendChange(change);
    return r.ok ? { status: "sent", data: r.data } : { status: "failed", error: r.error };
  },
  reportWaiting: () => {},
  dismissFailure: () => {},
};

const OutboxContext = createContext<OutboxState>(standIn);

/** Goes inside ConnectionProvider in the (app) layout. */
export function OutboxProvider({ children }: { children: ReactNode; userId: string; settings: OfflineSettings }) {
  return <OutboxContext.Provider value={standIn}>{children}</OutboxContext.Provider>;
}

export function useOutbox(): OutboxState {
  return useContext(OutboxContext);
}
