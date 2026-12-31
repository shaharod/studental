"use client";
/**
 * Shown on Home and My Patients while patient names can't be opened on this device (Revision 4):
 *   - it isn't added yet: names show as codes until a device I already use approves this one;
 *   - a phone browser: names are only in the installed app;
 *   - something went wrong with its key: says what. Only when the key itself can't be used (canReset, never
 *     for e.g. a lost connection) it offers "Set Up This Device Again", because that forgets the key.
 */
import Link from "next/link";
import { useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { NamesInApp } from "@/components/devices/names-in-app";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";
import { Button, Dialog } from "@/components/ui/dialog";
import { buttonClass } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

const BOX = "flex flex-wrap items-center gap-x-3 gap-y-2 sd-banner rounded-card px-4 py-3 text-subhead text-ink";

export function NeedsApprovalBanner({ addHref }: { addHref: string }) {
  const { status, namesOn } = useDeviceKey();
  const t = useT();
  // Names are off: nothing is locked here, and adding a device is optional. Only a broken key is worth a word.
  if (!namesOn && !(status.kind === "error" && status.canReset)) return null;
  if (status.kind === "phoneBrowser") return <NamesInApp look="banner" />;
  if (status.kind === "error") return <KeyErrorNote message={status.message} canReset={status.canReset === true} />;
  if (status.kind !== "needsApproval") return null;
  return (
    <div role="note" className={BOX}>
      <p className="flex-1">{t.devices.banner.locked}</p>
      <Link href={addHref} className={buttonClass("filled", "small")}>
        {t.devices.titles.add}
      </Link>
    </div>
  );
}

function KeyErrorNote({ message, canReset }: { message: string; canReset: boolean }) {
  const { resetThisDevice } = useDeviceKey();
  const t = useT();
  const B = t.devices.banner;
  const { guard } = useNeedsInternet();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await resetThisDevice(); // reloads the page
    } catch {
      setBusy(false);
      setError(t.devices.errors.somethingWrong);
    }
  }

  return (
    <div role="note" aria-label={B.problem} className={BOX}>
      <p className="min-w-48 flex-1">{message}</p>
      {canReset && <Button variant="tinted" size="small" onClick={() => setAsking(true)}>{B.setUpAgain}</Button>}
      {asking && (
        <Dialog title={B.setUpAgainTitle} onClose={() => !busy && setAsking(false)} narrow>
          <div className="flex flex-col gap-3 text-subhead text-ink">
            <p>{B.forgets}</p>
            <p className="font-medium">{B.onlyDevice}</p>
            {error && <p role="alert" className="text-danger">{error}</p>}
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="plain" onClick={() => setAsking(false)} disabled={busy}>{t.common.cancel}</Button>
              <Button variant="destructive" onClick={confirm} {...guard(B.setUpAgainConfirm, busy)}>{B.setUpAgainConfirm}</Button>
            </div>
            <NeedsInternetNote className="text-end" />
          </div>
        </Dialog>
      )}
    </div>
  );
}
