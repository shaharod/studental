"use client";
/**
 * Offline (O1): knows whether the app is online, and shows the "Offline, last updated 10:32" bar.
 * Owner: offline-engine. Contract: docs/offline-contract.md.
 *
 * STAND-IN: always online, no bar. offline-engine replaces it (same exports).
 */
import { createContext, useContext, type ReactNode } from "react";
import type { ConnectionState } from "@/lib/offline/types";

const always: ConnectionState = { online: true, lastUpdated: null, reportCopy: () => {} };
const Ctx = createContext<ConnectionState>(always);

/** Wraps the app's pages (in the (app) layout). renderedAt = when the server made this page (ms). */
export function ConnectionProvider({ children, renderedAt, userId }: { children: ReactNode; renderedAt: number; userId: string }) {
  void renderedAt;
  void userId;
  return <Ctx.Provider value={always}>{children}</Ctx.Provider>;
}

/** Any client component: { online, lastUpdated, reportCopy }. Outside the provider: always online. */
export function useConnection(): ConnectionState {
  return useContext(Ctx);
}
