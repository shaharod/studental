"use client";
/**
 * Add Patient from My Patients (no appointment needed; user, 2026-12-29).
 * The same rules as a new patient in New Appointment: a name AND a phone, "Already in My Patients?"
 * when it looks like one I have, and both stay on my devices (locked for my other devices).
 * The server only makes the code; then the patient's page opens.
 */
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LookAlikeBox } from "@/components/calendar/patient-picker";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { FormError, useFormCheck } from "@/components/ui/form";
import { useT } from "@/lib/i18n/client";
import { patientRoute } from "@/lib/app-routes";
import type { LookAlikeSettings } from "@/lib/calendar/types";
import { findLookAlikes } from "@/lib/patients/look-alike";
import { createMyPatient } from "@/server/patients/patient-actions";
import type { LocalPatients } from "./use-local-patients";

export function AddPatientDialog({
  local,
  myIds,
  lookAlike,
  onAdded,
  onClose,
}: {
  local: LocalPatients;
  /** My patients' ids (the look-alike check compares with these only). */
  myIds: Set<string>;
  /** Config patients.lookAlike. */
  lookAlike: LookAlikeSettings;
  /** The new patient is saved (their page opens): the list loads again. */
  onAdded: () => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const t = useT();
  const check = useFormCheck();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const lookAlikes = findLookAlikes({ name, phone }, local.patients.filter((p) => myIds.has(p.patientId)), lookAlike);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return setError(t.common.requiredMissing); // spaces only
    setBusy(true);
    setError(undefined);
    const result = await createMyPatient();
    if (!result.ok) {
      setBusy(false);
      return setError(result.error);
    }
    // Only now, with the code known, is the name saved: on this device, then locked to my other devices.
    await local.save({ patientId: result.data.id, code: result.data.code, name, phone });
    router.push(patientRoute(result.data.code));
    onAdded();
    onClose(); // the list stays next to the patient on computers, and this window belongs to it
  }

  function open(patientId: string) {
    const code = local.byId.get(patientId)?.code;
    if (!code) return;
    router.push(patientRoute(code));
    onClose();
  }

  return (
    <Dialog title={t.patients.add.title} onClose={onClose}>
      <form {...check.props} onSubmit={submit} className="flex flex-col gap-4">
        <TextField label={t.patients.name} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" required />
        <TextField label={t.patients.phone} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" dir="ltr" required />
        {lookAlikes.length > 0 && <LookAlikeBox lookAlikes={lookAlikes} onUse={open} useLabel={t.patients.add.open} />}
        <p className="text-footnote text-ink-2">
          {local.syncOnHere ? t.patients.savedSynced : t.patients.savedNotSynced}
        </p>
        <FormError message={check.message ?? error} />
        <Button type="submit" variant="filled" disabled={busy}>{t.patients.add.title}</Button>
      </form>
    </Dialog>
  );
}

/** Add Patient while names are off (config patients.namesOn): the server makes a code, and its page opens. */
export function AddCodeDialog({ onAdded, onClose }: { onAdded: () => void; onClose: () => void }) {
  const router = useRouter();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function add() {
    setBusy(true);
    setError(undefined);
    const result = await createMyPatient().catch(() => ({ ok: false as const, error: t.common.serverUnreachable }));
    if (!result.ok) {
      setBusy(false);
      return setError(result.error);
    }
    router.push(patientRoute(result.data.code));
    onAdded();
    onClose();
  }

  return (
    <Dialog title={t.patients.add.title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-subhead text-ink-2">{t.patients.add.codeOnly}</p>
        <FormError message={error} />
        <Button variant="filled" onClick={add} disabled={busy}>{t.patients.add.title}</Button>
      </div>
    </Dialog>
  );
}
