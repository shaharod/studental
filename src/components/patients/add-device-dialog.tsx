"use client";
/**
 * Adding THIS device to sync (Revision 3): paste or type my recovery key. The device checks
 * it's the right key for my account, keeps it, and unlocks my patients' names.
 */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import type { LocalPatients } from "./use-local-patients";
import { NeverAskNote } from "@/components/security/never-ask-note";

export function AddDeviceDialog({
  local,
  onClose,
  onDone,
}: {
  local: LocalPatients;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function add() {
    setBusy(true);
    setError(undefined);
    const result = await local.addThisDevice(typed).catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone(
      result.patients === 1
        ? "This device is added. 1 patient on it."
        : `This device is added. ${result.patients} patients on it.`,
    );
  }

  return (
    <Dialog title="Add This Device" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          Paste or type your recovery key: the one you saved when you turned sync on (in your email, a password
          manager, or on paper).
        </p>
        <Field
          label="Recovery key"
          value={typed}
          required
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="XXXX-XXXX-…"
          dir="ltr"
        />
        <NeverAskNote />
        <FormError message={error} />
        <Button variant="primary" disabled={busy || !typed.trim()} onClick={add}>
          Add this device
        </Button>
      </div>
    </Dialog>
  );
}
