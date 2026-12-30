"use client";
/**
 * How to install the app on this phone.
 *  - Android (Chrome): an "Install app" button opens Chrome's own install window.
 *    If Chrome hasn't offered it, the steps through the ⋮ menu.
 *  - iPhone/iPad (Safari or Chrome): no install button for websites, so the steps:
 *    Share → Add to Home Screen.
 *  - Computer: the browser's own install window, or where to find it.
 */
import { useState } from "react";
import { Button } from "@/components/ui/dialog";
import { promptInstall, useCanPromptInstall, useIsMobile, usePlatform } from "./install-state";
import { useT } from "@/lib/i18n/client";

export function InstallGuide({
  appName,
  backupFileOn,
  onInstalled,
}: {
  appName: string;
  /** Mention the backup file (config patients.backupFileOn). */
  backupFileOn: boolean;
  onInstalled?: () => void;
}) {
  const platform = usePlatform();
  const t = useT();
  const I = t.pwa.ios;
  const A = t.pwa.android;
  const canPrompt = useCanPromptInstall();
  const mobile = useIsMobile();
  const [declined, setDeclined] = useState(false);
  const name = appName;

  async function install() {
    const accepted = await promptInstall();
    if (accepted) onInstalled?.();
    else setDeclined(true);
  }

  return (
    <div className="flex flex-col gap-3 text-subhead text-ink">
      {canPrompt ? (
        <Button variant="filled" onClick={install}>{t.pwa.installApp}</Button>
      ) : platform === "ios" ? (
        <ol className="flex list-decimal flex-col gap-2 ps-5">
          <li>
            {I.s1a}<b>{I.s1b}</b>{I.s1c}<ShareIcon label={t.pwa.share} />{I.s1d}
          </li>
          <li>{I.s2a}<b>{I.s2b}</b>{I.s2c}</li>
          <li>{I.s3a}<b>{I.s3b}</b>{I.s3c(name)}</li>
        </ol>
      ) : !mobile ? (
        <ul className="flex list-disc flex-col gap-2 ps-5">
          <li>{t.pwa.computer.chrome}</li>
          <li>{t.pwa.computer.safari}</li>
        </ul>
      ) : (
        <ol className="flex list-decimal flex-col gap-2 ps-5">
          <li>{A.s1a}<b>{A.s1b}</b>{A.s1c}</li>
          <li>{A.s2a}<b>⋮</b>{A.s2b}</li>
          <li>{A.s3a}<b>{A.s3b}</b>{A.s3c}<b>{A.s3d}</b>{A.s3e}</li>
        </ol>
      )}
      {declined && <p className="text-ink-2" role="status">{t.pwa.declined}</p>}
      <p className="text-ink-2">
        {t.pwa.fromNow(name)}
        {backupFileOn && t.pwa.moveNames}
      </p>
    </div>
  );
}

/** Apple's share symbol: a box with an arrow pointing up. */
function ShareIcon({ label }: { label: string }) {
  return (
    <svg aria-label={label} role="img" viewBox="0 0 24 24" className="inline h-4 w-4 align-text-bottom" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3v12M8 7l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" strokeLinecap="round" />
    </svg>
  );
}
