"use client";
/**
 * How to install the app on this phone.
 *  - Android (Chrome): an "Install app" button opens Chrome's own install window.
 *    If Chrome hasn't offered it, the steps through the ⋮ menu.
 *  - iPhone/iPad (Safari or Chrome): no install button for websites, so the steps:
 *    Share → Add to Home Screen.
 */
import { useState } from "react";
import { Button } from "@/components/ui/dialog";
import { promptInstall, useCanPromptInstall, usePlatform } from "./install-state";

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
  const canPrompt = useCanPromptInstall();
  const [declined, setDeclined] = useState(false);
  const name = appName;

  async function install() {
    const accepted = await promptInstall();
    if (accepted) onInstalled?.();
    else setDeclined(true);
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      {canPrompt ? (
        <Button variant="primary" onClick={install}>Install app</Button>
      ) : platform === "ios" ? (
        <ol className="flex list-decimal flex-col gap-2 ps-5">
          <li>
            Tap the <b>Share</b> button <ShareIcon /> (Safari: at the bottom of the screen; Chrome: next to the
            address).
          </li>
          <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
          <li>Tap <b>Add</b>. {name} is now on your home screen.</li>
        </ol>
      ) : (
        <ol className="flex list-decimal flex-col gap-2 ps-5">
          <li>Open this page in <b>Chrome</b>.</li>
          <li>Tap the menu <b>⋮</b> (top corner).</li>
          <li>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</li>
        </ol>
      )}
      {declined && <p className="text-zinc-500" role="status">Not installed. You can install it later from Account Settings.</p>}
      <p className="text-zinc-600 dark:text-zinc-400">
        From now on, open {name} from its icon.
        {backupFileOn &&
          " Patient names you typed in the browser stay in the browser: to move them, save a backup file on the My Patients page here, then load it in the app."}
      </p>
    </div>
  );
}

/** Apple's share symbol: a box with an arrow pointing up. */
function ShareIcon() {
  return (
    <svg aria-label="Share" role="img" viewBox="0 0 24 24" className="inline h-4 w-4 align-text-bottom" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3v12M8 7l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" strokeLinecap="round" />
    </svg>
  );
}
