"use client";
/**
 * Bottom of Account Settings: "Log out of all devices" (e.g. after losing a phone).
 * Asks once more before it acts (and says so when changes made offline still wait to send: they
 * are deleted too). This page is outside the app frame, so the count is read from the device.
 */
import { useState } from "react";
import { useOutbox } from "@/components/offline/outbox";
import { Button, Dialog } from "@/components/ui/dialog";
import { logoutLosesChanges } from "@/lib/form-messages";
import { clearOutboxOnLogout, countWaitingOnDevice } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { signOutEverywhere } from "@/server/auth/actions";

export function LogOutEverywhere() {
  const [asking, setAsking] = useState(false);
  const [onDevice, setOnDevice] = useState(0);
  const inFrame = useOutbox().waitingCount; // 0 outside the app frame
  const waiting = Math.max(inFrame, onDevice);
  return (
    <section className="flex flex-col gap-3">
      {/* Plain red text under the list, like the last row of a phone's Settings. */}
      <button
        type="button"
        onClick={() => {
          setAsking(true);
          void countWaitingOnDevice().then(setOnDevice);
        }}
        className="self-start text-sm font-medium text-red-700 hover:underline dark:text-red-300"
      >
        Log out of all devices
      </button>
      {asking && (
        <Dialog title="Log out of all devices?" onClose={() => setAsking(false)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              You&apos;ll be logged out on every phone and computer, this one too, and will need to log in again on each.
            </p>
            {waiting > 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{logoutLosesChanges(waiting)}</p>}
            <div className="flex flex-col gap-2">
              {/* This device's saved offline copies and waiting changes go first; other devices drop their copies on their next page load. */}
              <form action={async () => { await turnOffOnLogout(); await clearOutboxOnLogout(); await wipeOfflineData(); await signOutEverywhere(); }}>
                <Button type="submit" variant="danger" className="w-full">Log out everywhere</Button>
              </form>
              <Button onClick={() => setAsking(false)}>Cancel</Button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  );
}
