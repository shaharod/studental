"use client";
/**
 * Offline (O1 + O2): the thin grey bar at the top of the app.
 *  - Offline: "Offline, last updated 10:32" (when what's on screen came from the server; the day
 *    too when it's not today), plus "· 2 changes waiting to send" while changes wait.
 *  - Online with changes waiting: "2 changes waiting to send" alone, until everything is sent.
 *  - Under it, one line per waiting change the server refused, with an OK button that dismisses it.
 * Owner: o2-engine (O1: offline-engine).
 */
import { useState } from "react";
import { COULD_NOT_SEND, waitingToSend } from "@/lib/form-messages";
import type { OutboxFailure } from "@/lib/offline/types";
import { updatedLabel } from "@/lib/offline/updated-label";
import { useConnection } from "./connection";
import { useOutbox } from "./outbox";

const BAR = "rounded-md bg-zinc-100 px-3 py-1.5 text-center text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300";

export function OfflineBar({ timeZone }: { timeZone: string }) {
  const { online, lastUpdated } = useConnection();
  const { waitingCount, failures, dismissFailure } = useOutbox();
  const waitingText = waitingCount > 0 ? waitingToSend(waitingCount) : null;
  if (online && !waitingText && failures.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {!online ? (
        <OfflineLine lastUpdated={lastUpdated} timeZone={timeZone} waitingText={waitingText} />
      ) : (
        waitingText && (
          <p role="status" className={BAR}>
            {waitingText}
          </p>
        )
      )}
      {failures.length > 0 && <Failures failures={failures} onDismiss={dismissFailure} />}
    </div>
  );
}

function OfflineLine({ lastUpdated, timeZone, waitingText }: { lastUpdated: number | null; timeZone: string; waitingText: string | null }) {
  const [now] = useState(() => Date.now()); // "today" = the day the app went offline
  const offline = lastUpdated === null ? "Offline" : `Offline, last updated ${updatedLabel(lastUpdated, now, timeZone)}`;
  return (
    <p role="status" className={BAR}>
      {waitingText ? `${offline} · ${waitingText}` : offline}
    </p>
  );
}

/** "Couldn't be saved: Approve: Filling, Mon 15 Dec 10:00. This request's time has already passed." [OK] */
function Failures({ failures, onDismiss }: { failures: OutboxFailure[]; onDismiss: (itemId: string) => void }) {
  return (
    <div role="alert" className="flex flex-col gap-1.5">
      {failures.map((f) => (
        <div key={f.item.id} className="flex items-center gap-3 rounded-md border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700">
          <p className="flex-1">
            {COULD_NOT_SEND}: {f.item.label}. {f.error}
          </p>
          <button
            type="button"
            onClick={() => onDismiss(f.item.id)}
            className="rounded-md border border-zinc-300 px-2.5 py-0.5 text-sm font-medium dark:border-zinc-700"
          >
            OK
          </button>
        </div>
      ))}
    </div>
  );
}
