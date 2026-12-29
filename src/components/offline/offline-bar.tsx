"use client";
/**
 * Offline (O1 + O2): the thin bar at the top of the app.
 *  - Offline: "Offline, last updated 10:32" (when what's on screen came from the server; the day
 *    too when it's not today), plus "· 2 changes waiting to send" while changes wait.
 *  - Online with changes waiting: "2 changes waiting to send" alone, until everything is sent.
 *  - Under it, one line per waiting change the server refused, with an OK button that dismisses it.
 * Owner: o2-engine (O1: offline-engine).
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useFormatLocale, useT } from "@/lib/i18n/client";
import type { OutboxFailure } from "@/lib/offline/types";
import { updatedLabel } from "@/lib/offline/updated-label";
import { useConnection } from "./connection";
import { useOutbox } from "./outbox";

const BAR = "sd-banner rounded-card px-4 py-2 text-center text-footnote text-ink-2";

export function OfflineBar({ timeZone }: { timeZone: string }) {
  const { online, lastUpdated } = useConnection();
  const { waitingCount, failures, dismissFailure } = useOutbox();
  const t = useT();
  const waitingText = waitingCount > 0 ? t.offline.waitingToSend(waitingCount) : null;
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
  const t = useT();
  const formatLocale = useFormatLocale();
  const [now] = useState(() => Date.now()); // "today" = the day the app went offline
  const offline = lastUpdated === null ? t.offline.offline : t.offline.offlineUpdated(updatedLabel(lastUpdated, now, timeZone, formatLocale));
  return (
    <p role="status" className={BAR}>
      {waitingText ? `${offline} · ${waitingText}` : offline}
    </p>
  );
}

/** "Couldn't be saved: Approve: Filling, Mon 15 Dec 10:00. This request's time has already passed." [OK] */
function Failures({ failures, onDismiss }: { failures: OutboxFailure[]; onDismiss: (itemId: string) => void }) {
  const t = useT();
  return (
    <div role="alert" className="flex flex-col gap-2">
      {failures.map((f) => (
        <div key={f.item.id} className="sd-banner flex items-center gap-3 rounded-card px-4 py-2.5 text-subhead text-ink">
          <p className="flex-1">
            {t.offline.couldNotSend}: {f.item.label}. {f.error}
          </p>
          <Button variant="tinted" size="small" className="self-center" onClick={() => onDismiss(f.item.id)}>{t.common.ok}</Button>
        </div>
      ))}
    </div>
  );
}
