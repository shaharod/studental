"use client";
/**
 * Offline (O1 + O2): the thin bar at the top of the app.
 *  - Offline: the offline icon and "Offline". Nothing else: changes waiting on the device are sent by themselves.
 *  - With config offline.showDetails (while developing): also when the screen's data was last updated and
 *    how many changes wait, and that count while online too, until everything is sent.
 *  - Under it, one line per waiting change the server refused, with an OK button that dismisses it.
 * Owner: o2-engine (O1: offline-engine).
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { useFormatLocale, useT } from "@/lib/i18n/client";
import type { OutboxFailure } from "@/lib/offline/types";
import { updatedLabel } from "@/lib/offline/updated-label";
import { useConnection } from "./connection";
import { useOutbox } from "./outbox";

const BAR = "sd-banner rounded-card px-4 py-2 text-center text-footnote text-ink-2";

export function OfflineBar({ timeZone, showDetails }: { timeZone: string; showDetails: boolean }) {
  const { online, lastUpdated } = useConnection();
  const { waitingCount, failures, dismissFailure } = useOutbox();
  const t = useT();
  const waitingText = showDetails && waitingCount > 0 ? t.offline.waitingToSend(waitingCount) : null;
  return (
    <>
      {/* Never shown: how many changes wait, for the tests (the live app doesn't say it). */}
      <span hidden data-waiting={waitingCount} />
      {(!online || waitingText || failures.length > 0) && (
        <div className="flex flex-col gap-2">
          {!online ? (
            <p role="status" className={`${BAR} flex items-center justify-center gap-1.5`}>
              <Icon name="offline" size={16} />
              <span>
                {showDetails ? <Updated lastUpdated={lastUpdated} timeZone={timeZone} /> : t.offline.offline}
                {waitingText && ` · ${waitingText}`}
              </span>
            </p>
          ) : (
            waitingText && (
              <p role="status" className={BAR}>
                {waitingText}
              </p>
            )
          )}
          {failures.length > 0 && <Failures failures={failures} onDismiss={dismissFailure} />}
        </div>
      )}
    </>
  );
}

/** "Offline, last updated 10:32" (the day too when it's not today). */
function Updated({ lastUpdated, timeZone }: { lastUpdated: number | null; timeZone: string }) {
  const t = useT();
  const formatLocale = useFormatLocale();
  const [now] = useState(() => Date.now()); // "today" = the day the app went offline
  return lastUpdated === null ? t.offline.offline : t.offline.offlineUpdated(updatedLabel(lastUpdated, now, timeZone, formatLocale));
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
