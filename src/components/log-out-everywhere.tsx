"use client";
/**
 * Bottom of Account Settings, a red row: "Log Out of All Devices" (e.g. after losing a phone).
 * Asks once more before it acts (and says so when changes made offline still wait to send: they
 * are deleted too). This page is outside the app frame, so the count is read from the device.
 */
import { useState } from "react";
import { useOutbox } from "@/components/offline/outbox";
import { CardRow } from "@/components/ui/card";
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
    <>
      <CardRow
        label="Log Out of All Devices"
        danger
        onClick={() => {
          setAsking(true);
          void countWaitingOnDevice().then(setOnDevice);
        }}
      />
      {asking && (
        <Dialog title="Log Out of All Devices?" onClose={() => setAsking(false)}>
          <div className="flex flex-col gap-4">
            <p className="text-subhead text-ink-2">
              You&apos;ll be logged out on every phone and computer, this one too, and will need to log in again on each.
            </p>
            {waiting > 0 && <p className="text-subhead text-ink-2">{logoutLosesChanges(waiting)}</p>}
            <div className="flex flex-col gap-2">
              {/* This device's saved offline copies and waiting changes go first; other devices drop their copies on their next page load. */}
              <form action={async () => { await turnOffOnLogout(); await clearOutboxOnLogout(); await wipeOfflineData(); await signOutEverywhere(); }}>
                <Button type="submit" variant="destructive" className="w-full">Log Out Everywhere</Button>
              </form>
              <Button variant="plain" onClick={() => setAsking(false)}>Cancel</Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
