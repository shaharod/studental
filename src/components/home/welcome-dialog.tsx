"use client";
/**
 * Stage E1: the welcome message, shown on Home once right after each login (not every time the app opens,
 * so it gets read). It reminds the user that the app holds sensitive information and to keep the recovery key safe.
 *
 * "Show my recovery key" appears only when THIS device has the key (it reads it from the device, never the server).
 * OK (or closing the window) removes "?welcome=1" from the address, so a refresh doesn't show it again.
 */
import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { RecoveryKeyBox } from "@/components/patients/recovery-key-box";
import { ROUTES } from "@/lib/auth/routes";
import { openPatientStore } from "@/lib/patients/local-store";

export function WelcomeDialog({ dbName, userId }: { dbName: string; userId: string }) {
  const [open, setOpen] = useState(true);
  /** This device's copy of my recovery key; null = none here; undefined = still reading. */
  const [recoveryKey, setRecoveryKey] = useState<string | null>();
  const [keyShown, setKeyShown] = useState(false);

  useEffect(() => {
    let cancelled = false;
    openPatientStore(dbName, userId)
      .then(async (store) => {
        const key = await store.getRecoveryKey();
        store.close();
        if (!cancelled) setRecoveryKey(key);
      })
      .catch(() => !cancelled && setRecoveryKey(null)); // e.g. a private browsing window
    return () => {
      cancelled = true;
    };
  }, [dbName, userId]);

  if (!open) return null;

  function close() {
    setOpen(false);
    window.history.replaceState(null, "", ROUTES.home);
  }

  return (
    <Dialog title="Welcome!" onClose={close}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">This app holds sensitive information (patient names and procedures).</p>
        {recoveryKey && (
          <>
            <p className="text-sm">
              Keep your recovery key somewhere safe: it&apos;s the only way to see the names on a new device. You can
              also find it anytime in Account Settings.
            </p>
            {keyShown ? (
              <>
                <RecoveryKeyBox recoveryKey={recoveryKey} />
                <Button onClick={() => setKeyShown(false)}>Hide my recovery key</Button>
              </>
            ) : (
              <Button onClick={() => setKeyShown(true)}>Show my recovery key</Button>
            )}
          </>
        )}
        <Button variant="primary" onClick={close}>OK</Button>
      </div>
    </Dialog>
  );
}
