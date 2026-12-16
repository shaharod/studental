"use client";
/**
 * Offline (O1): the thin grey bar "Offline, last updated 10:32" at the top of the app, shown only
 * while offline. The time is when what's on screen came from the server (the day too when it's not
 * today). Owner: offline-engine.
 */
import { useState } from "react";
import { updatedLabel } from "@/lib/offline/updated-label";
import { useConnection } from "./connection";

export function OfflineBar({ timeZone }: { timeZone: string }) {
  const { online, lastUpdated } = useConnection();
  return online ? null : <Bar lastUpdated={lastUpdated} timeZone={timeZone} />;
}

function Bar({ lastUpdated, timeZone }: { lastUpdated: number | null; timeZone: string }) {
  const [now] = useState(() => Date.now()); // "today" = the day the app went offline
  return (
    <p role="status" className="rounded-md bg-zinc-100 px-3 py-1.5 text-center text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
      {lastUpdated === null ? "Offline" : `Offline, last updated ${updatedLabel(lastUpdated, now, timeZone)}`}
    </p>
  );
}
