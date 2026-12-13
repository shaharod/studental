"use client";
/**
 * Account Settings, "Sync across my devices" (Revision 3): turn sync on, add this device,
 * show my recovery key, download the recovery sheet (stage E2), or remove this device.
 *
 * The key shown here is THIS device's copy (the server never has it).
 * "Remove this device" makes this device forget the key and its copy of the names;
 * my other devices and the locked copy on the server stay as they are.
 */
import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { CheckIcon, CopyIcon, DownloadIcon, KeyIcon } from "@/components/ui/icons";
import type { CalendarSettings } from "@/lib/calendar/types";
import { buildRecoverySheet, recoverySheetFileName } from "@/lib/patients/recovery-sheet";
import { getPatientSync } from "@/server/patients/sync-actions";
import { AddDeviceDialog } from "./add-device-dialog";
import { saveFile } from "./save-file";
import { SyncSetupDialog } from "./sync-setup-dialog";
import { useLocalPatients } from "./use-local-patients";

const muted = "text-sm text-zinc-600 dark:text-zinc-400";
/** A very short description right under a row's name: faded grey, italic. */
const hint = "text-xs italic text-zinc-500 dark:text-zinc-400";
/** The faded line between groups, the same as between patients on My Patients. */
const groupLine =
  "relative pb-4 after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 dark:after:bg-zinc-700";
/** A small square button that shows only an icon (its name is in aria-label). */
const iconButton =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-md [&>svg]:h-[18px] [&>svg]:w-[18px] border border-zinc-300 text-zinc-700 hover:bg-zinc-100 aria-pressed:bg-zinc-200 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:aria-pressed:bg-zinc-700";

export function SyncSection({
  settings,
  userId,
  email,
  appName,
}: {
  settings: CalendarSettings;
  userId: string;
  email: string;
  appName: string;
}) {
  const local = useLocalPatients(settings, userId);
  /** Sync on for my account (maybe set up on another device); null while loading. */
  const [accountSync, setAccountSync] = useState<boolean | null>(null);
  const [dialog, setDialog] = useState<"setup" | "add" | "remove" | null>(null);
  const [keyShown, setKeyShown] = useState(false);
  const [message, setMessage] = useState<string>();

  /** Asks the server whether sync is on for my account (it may have been turned on on another device). */
  const recheck = async (): Promise<boolean | null> => {
    const r = await getPatientSync();
    if (!r.ok) return null;
    setAccountSync(r.data.on);
    return r.data.on;
  };

  // Now, and again whenever this page comes back to the front: another device may have turned sync on meanwhile.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      getPatientSync().then((r) => r.ok && setAccountSync(r.data.on));
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);

  /** "Turn on sync": check first, so a device never makes a second key for an account that already has one. */
  async function startSetup() {
    setMessage(undefined);
    const on = await recheck();
    if (on) {
      setMessage("Sync was already turned on from another device. Add this device with your recovery key.");
      return setDialog("add");
    }
    setDialog("setup");
  }

  /** Makes the recovery sheet (a PDF) here on the device and saves it: the key never goes to the server. */
  async function downloadRecoverySheet() {
    if (!local.recoveryKey) return;
    setMessage(undefined);
    const now = new Date();
    const bytes = buildRecoverySheet({
      appName,
      email,
      recoveryKey: local.recoveryKey,
      appUrl: window.location.origin,
      now,
      timeZone: settings.timeZone,
    });
    const name = recoverySheetFileName(settings.recoverySheetFilePrefix, now, settings.timeZone);
    const saved = await saveFile(new File([bytes as BlobPart], name, { type: "application/pdf" }), { downloadOnComputers: true });
    if (saved === "shared") setMessage("Recovery sheet ready. Keep it somewhere only you can open.");
    if (saved === "downloaded") setMessage(`Saved ${name}. Keep it somewhere only you can open.`);
  }

  const loading = !(local.ready || local.unavailable) || accountSync === null;
  const done = (text: string) => {
    setDialog(null);
    setKeyShown(false);
    setMessage(text);
  };

  return (
    <section className="flex flex-col gap-3">
      {loading ? (
        <p className="text-sm">Loading…</p>
      ) : local.unavailable ? (
        <p role="alert" className="text-sm text-red-700">This browser won&apos;t store patient names (private window?).</p>
      ) : local.syncOnHere ? (
        <>
          <div className={`flex flex-col gap-1 ${groupLine}`}>
            <h3 className="text-sm font-semibold">Syncing</h3>
            <p className="text-sm">✓ Synced on this device</p>
            <p className={muted}>
              Names and phones you save are sent, locked, to your other devices. Nobody else can read them.
            </p>
          </div>
          <div className={`flex flex-col gap-2 ${groupLine}`}>
            <h3 className="text-sm font-semibold">Recovery Key</h3>
            {/* Only the icons act (the words are labels). */}
            <div className="flex items-center justify-between gap-3">
              <span className="flex flex-col">
                <span className="text-sm">Show my recovery key</span>
                <span className={hint}>Unlocks your patient names on a new device.</span>
              </span>
              <button
                type="button"
                aria-label={keyShown ? "Hide my recovery key" : "Show my recovery key"}
                title={keyShown ? "Hide my recovery key" : "Show my recovery key"}
                aria-pressed={keyShown}
                onClick={() => setKeyShown(!keyShown)}
                className={iconButton}
              >
                <KeyIcon />
              </button>
            </div>
            {keyShown && local.recoveryKey && <SmallKey recoveryKey={local.recoveryKey} />}
            <div className="flex items-center justify-between gap-3">
              <span className="flex flex-col">
                <span className="text-sm">Download recovery sheet</span>
                <span className={hint}>A PDF with your key and the steps for a new device.</span>
              </span>
              <button
                type="button"
                aria-label="Download recovery sheet"
                title="Download recovery sheet"
                onClick={downloadRecoverySheet}
                className={iconButton}
              >
                <DownloadIcon />
              </button>
            </div>
          </div>
          {/* Set apart at the bottom, as plain red text, so it isn't tapped by accident. */}
          <button
            type="button"
            onClick={() => setDialog("remove")}
            className="mt-2 self-start text-sm font-medium text-red-700 hover:underline dark:text-red-300"
          >
            Remove this device
          </button>
        </>
      ) : accountSync ? (
        <>
          <p className={muted}>
            Sync is on for your account, but this device doesn&apos;t have your recovery key yet. Add it to see your
            patients&apos; names here too.
          </p>
          <Button variant="primary" size="small" onClick={() => setDialog("add")}>Add this device</Button>
        </>
      ) : (
        <>
          <p className={muted}>
            See your patients&apos; names on all your devices (phone, computer). Names are locked with a recovery key
            only you have before they leave this device. Nobody else can read them, including Studental and your
            partner.
          </p>
          <Button variant="primary" size="small" onClick={startSetup}>Turn on sync</Button>
        </>
      )}
      {message && <p role="status" className="text-sm text-green-800 dark:text-green-300">{message}</p>}
      <FormError message={local.syncError} />

      {dialog === "setup" && (
        <SyncSetupDialog
          settings={settings}
          email={email}
          local={local}
          onClose={() => setDialog(null)}
          onDone={(text) => {
            setAccountSync(true);
            done(text);
          }}
        />
      )}
      {dialog === "add" && <AddDeviceDialog local={local} onClose={() => setDialog(null)} onDone={done} />}
      {dialog === "remove" && <RemoveDeviceDialog local={local} onClose={() => setDialog(null)} onDone={done} />}
    </section>
  );
}

function RemoveDeviceDialog({
  local,
  onClose,
  onDone,
}: {
  local: ReturnType<typeof useLocalPatients>;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function remove() {
    setBusy(true);
    setError(undefined);
    const result = await local.removeThisDevice().catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone("This device is removed. Your other devices still have your patients.");
  }

  return (
    <Dialog title="Remove This Device?" onClose={onClose} narrow>
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          This device will forget your recovery key and your patient names. Your other devices keep them.
        </p>
        <p className="text-sm">To add it back later, you&apos;ll need your recovery key.</p>
        <FormError message={error} />
        <Button variant="danger" disabled={busy} onClick={remove}>Remove this device</Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Dialog>
  );
}

/** My recovery key on one small line, with a copy icon next to it. */
function SmallKey({ recoveryKey }: { recoveryKey: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(recoveryKey);
      setFailed(false);
      setCopied(true);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-end gap-2" dir="ltr">
        <span aria-label="Your recovery key" className="font-mono text-xs font-semibold break-all select-all">
          {recoveryKey}
        </span>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? "Copied" : "Copy key"}
          title={copied ? "Copied" : "Copy key"}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
        </button>
      </div>
      {copied && <p role="status" className="text-right text-xs text-zinc-600 dark:text-zinc-400">Copied</p>}
      {failed && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          Couldn&apos;t copy here. Select the key and copy it by hand.
        </p>
      )}
    </div>
  );
}
