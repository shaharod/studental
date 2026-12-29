"use client";
/**
 * Account Settings → This Device: is the app installed, is the on-device data protected, and
 * notifications on this device (N1).
 */
import { useEffect, useState } from "react";
import { NotificationsRow } from "@/components/push/notifications-row";
import { SettingsText } from "@/components/settings/settings-parts";
import { Card, CardRow } from "@/components/ui/card";
import { CheckIcon } from "@/components/ui/icons";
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
    <section className="flex flex-col gap-5">
      {standalone ? (
        <Card>
          <CardRow label={`${appName} is installed`} value={<CheckIcon />} />
        </Card>
      ) : (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-subhead text-ink-2">
            Install {appName} so it opens full screen from its own icon, and your device keeps the
            patient names you type.
          </p>
          <InstallGuide appName={appName} backupFileOn={backupFileOn} />
        </Card>
      )}
      {keep === "kept" && (
        <Card>
          <div role="status">
            <CardRow label="This device keeps your patient list" value={<CheckIcon />} />
          </div>
        </Card>
      )}
      {keep === "not-kept" && (
        <>
          <Card>
            <CardRow label={<span className="text-accent">Ask the Device to Keep My Data</span>} onClick={askKeep} />
          </Card>
          <SettingsText below>
            Your device may clear the patient list when it runs low on space.{backupFileOn && " Save a backup file now and then."}
          </SettingsText>
        </>
      )}
      <NotificationsRow userId={userId} ownerKey={pushOwnerKey} />
    </section>
  );
}
