"use client";
/**
 * Account Settings → This Device: is the app installed, is the on-device data protected, and
 * notifications on this device (N1).
 */
import { useEffect, useState } from "react";
import { NotificationsRow } from "@/components/push/notifications-row";
import { Button } from "@/components/ui/dialog";
import { InstallGuide } from "./install-guide";
import { useIsStandalone } from "./install-state";
import { requestKeepData } from "./pwa-setup";

type KeepState = "unknown" | "unsupported" | "kept" | "not-kept";

export function DeviceSection({
  appName,
  backupFileOn,
  userId,
  pushOwnerKey,
}: {
  appName: string;
  backupFileOn: boolean;
  userId: string;
  /** localStorage key noting who turned notifications on here (config push.deviceOwnerKey). */
  pushOwnerKey: string;
}) {
  const standalone = useIsStandalone();
  const [keep, setKeep] = useState<KeepState>("unknown");

  useEffect(() => {
    const check = navigator.storage?.persisted ? navigator.storage.persisted() : Promise.resolve(null);
    check.then((p) => setKeep(p === null ? "unsupported" : p ? "kept" : "not-kept"));
  }, []);

  async function askKeep() {
    setKeep((await requestKeepData()) ? "kept" : "not-kept");
  }

  return (
    <section className="flex flex-col gap-3">
      {standalone ? (
        <p className="text-sm">✓ {appName} is installed.</p>
      ) : (
        <>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Install {appName} so it opens full screen from its own icon, and your device keeps the
            patient names you type.
          </p>
          <InstallGuide appName={appName} backupFileOn={backupFileOn} />
        </>
      )}
      {keep === "kept" && <p className="text-sm" role="status">✓ This device keeps your patient list.</p>}
      {keep === "not-kept" && (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-zinc-600 dark:text-zinc-400">
            Your device may clear the patient list when it runs low on space.{backupFileOn && " Save a backup file now and then."}
          </p>
          <Button size="small" onClick={askKeep}>Ask the device to keep my data</Button>
        </div>
      )}
      <NotificationsRow userId={userId} ownerKey={pushOwnerKey} />
    </section>
  );
}
