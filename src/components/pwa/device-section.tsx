"use client";
/**
 * Account page, "This phone": is the app installed, and is the on-device data protected?
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/dialog";
import { InstallGuide } from "./install-guide";
import { useIsStandalone } from "./install-state";
import { requestKeepData } from "./pwa-setup";

type KeepState = "unknown" | "unsupported" | "kept" | "not-kept";

export function DeviceSection({ appName, backupFileOn }: { appName: string; backupFileOn: boolean }) {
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
      <h3 className="font-semibold">This Device</h3>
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
          <Button onClick={askKeep}>Ask the device to keep my data</Button>
        </div>
      )}
    </section>
  );
}
