"use client";
/**
 * Bottom of Account Settings, a red row: "Log Out of All Devices" (e.g. after losing a phone).
 * Asks once more before it acts (and says so when changes made offline still wait to send: they
 * are deleted too). This page is outside the app frame, so the count is read from the device.
 */
import { useState } from "react";
import { useOutbox } from "@/components/offline/outbox";
import { CardRow } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { Button, Dialog } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n/client";
import { clearOutboxOnLogout, countWaitingOnDevice } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { signOutEverywhere } from "@/server/auth/actions";

export function LogOutEverywhere() {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [onDevice, setOnDevice] = useState(0);
  const inFrame = useOutbox().waitingCount; // 0 outside the app frame
  const waiting = Math.max(inFrame, onDevice);
  return (
    <>
      <CardRow
        label={t.settings.logOutAll.row}
        danger
        icon={<Icon name="logOut" size={18} />}
        onClick={() => {
          setAsking(true);
          void countWaitingOnDevice().then(setOnDevice);
        }}
      />
      {asking && (
        <Dialog title={t.settings.logOutAll.title} onClose={() => setAsking(false)}>
          <div className="flex flex-col gap-4">
            <p className="text-subhead text-ink-2">{t.settings.logOutAll.body}</p>
            {waiting > 0 && <p className="text-subhead text-ink-2">{t.offline.logoutLosesChanges(waiting)}</p>}
            <div className="flex flex-col gap-2">
              {/* This device's saved offline copies and waiting changes go first; other devices drop their copies on their next page load. */}
              <form action={async () => { await turnOffOnLogout(); await clearOutboxOnLogout(); await wipeOfflineData(); await signOutEverywhere(); }}>
                <Button type="submit" variant="destructive" className="w-full">{t.settings.logOutAll.confirm}</Button>
              </form>
              <Button variant="plain" onClick={() => setAsking(false)}>{t.common.cancel}</Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
