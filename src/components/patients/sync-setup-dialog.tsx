"use client";
/**
 * Turning sync on (Revision 3): shows my NEW recovery key once, with a big warning,
 * ways to save it, and then asks for its last characters, so saving can't be skipped.
 *
 * "Email it to myself" opens MY OWN mail app with the key in the message; it is sent
 * from my account to my own inbox and never passes through our server.
 */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import type { CalendarSettings } from "@/lib/calendar/types";
import { lastChars, newRecoveryKey } from "@/lib/patients/sync-crypto";
import type { LocalPatients } from "./use-local-patients";

export function SyncSetupDialog({
  settings,
  email,
  local,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  email: string;
  local: LocalPatients;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const format = settings.patientSync;
  // Made once when the window opens (useState, not useMemo: React may recompute a memo).
  const [key] = useState(() => newRecoveryKey(format));
  const [step, setStep] = useState<"save" | "confirm">("save");
  const [copied, setCopied] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const mail =
    `mailto:${encodeURIComponent(email)}` +
    `?subject=${encodeURIComponent("My Studental recovery key")}` +
    `&body=${encodeURIComponent(
      `My Studental recovery key:\n\n${key}\n\n` +
        "It unlocks my patient names on a new phone or computer. Keep this email.\n" +
        "If I lose this key and all my devices, my patient names are gone for good. Nobody, including Studental, can recover them.",
    )}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
    } catch {
      setError("Couldn't copy here. Select the key and copy it by hand.");
    }
  }

  async function turnOn() {
    const want = lastChars(key, format.confirmChars);
    if (typed.toUpperCase().replace(/[\s-]/g, "") !== want) {
      return setError(`That doesn't match. Type the last ${format.confirmChars} characters of your key.`);
    }
    setBusy(true);
    setError(undefined);
    const result = await local.turnOnSync(key);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone(
      result.sent === 1
        ? "Sync is on. 1 patient was saved, locked."
        : `Sync is on. ${result.sent} patients were saved, locked.`,
    );
  }

  return (
    <Dialog title="Sync across my devices" onClose={onClose}>
      {step === "save" ? (
        <div className="flex flex-col gap-4">
          <div role="alert" className="rounded-lg border-2 border-red-600 bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
            <p className="font-semibold">Save this recovery key somewhere safe, and not only on this device.</p>
            <p className="mt-1">
              It&apos;s the only way to see your patient names on a new phone or computer. If you lose it and all
              your devices, your patient names are gone for good. <strong>Nobody, including Studental, can recover them.</strong>
            </p>
          </div>
          <p
            aria-label="Your recovery key"
            className="rounded-lg bg-zinc-100 p-3 text-center font-mono text-lg font-semibold tracking-wide break-all select-all dark:bg-zinc-800"
            dir="ltr"
          >
            {key}
          </p>
          <div className="flex flex-col gap-2">
            <a
              href={mail}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-center font-medium dark:border-zinc-700"
            >
              Email it to myself
            </a>
            <Button onClick={copy}>{copied ? "Copied" : "Copy key"}</Button>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            &quot;Email it to myself&quot; opens your own mail app, addressed to {email || "you"}. Check the address
            before you send. You can also keep the key in a password manager, or on paper.
          </p>
          <FormError message={error} />
          <Button variant="primary" onClick={() => { setError(undefined); setStep("confirm"); }}>
            I saved it
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm">To make sure it&apos;s saved: type the last {format.confirmChars} characters of your key.</p>
          <Field
            label={`Last ${format.confirmChars} characters`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            dir="ltr"
          />
          <FormError message={error} />
          <Button variant="primary" disabled={busy} onClick={turnOn}>Turn on sync</Button>
          <Button onClick={() => { setError(undefined); setStep("save"); }}>Show the key again</Button>
        </div>
      )}
    </Dialog>
  );
}
