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
import { FormError, REQUIRED_MISSING, useFormCheck } from "@/components/ui/form";
import { patientRoute } from "@/lib/app-routes";
import type { LookAlikeSettings } from "@/lib/calendar/types";
import { findLookAlikes } from "@/lib/patients/look-alike";
import { createMyPatient } from "@/server/patients/patient-actions";
import type { LocalPatients } from "./use-local-patients";

export function AddPatientDialog({
  local,
  myIds,
  lookAlike,
  onClose,
}: {
  local: LocalPatients;
  /** My patients' ids (the look-alike check compares with these only). */
  myIds: Set<string>;
  /** Config patients.lookAlike. */
  lookAlike: LookAlikeSettings;
  onClose: () => void;
}) {
  const router = useRouter();
  const check = useFormCheck();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const lookAlikes = findLookAlikes({ name, phone }, local.patients.filter((p) => myIds.has(p.patientId)), lookAlike);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return setError(REQUIRED_MISSING); // spaces only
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
  }

  function open(patientId: string) {
    const code = local.byId.get(patientId)?.code;
    if (code) router.push(patientRoute(code));
  }

  return (
    <Dialog title="Add Patient" onClose={onClose}>
      <form {...check.props} onSubmit={submit} className="flex flex-col gap-4">
        <TextField label="Patient name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" required />
        <TextField label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" dir="ltr" required />
        {lookAlikes.length > 0 && <LookAlikeBox lookAlikes={lookAlikes} onUse={open} useLabel="Open" />}
        <p className="text-footnote text-ink-2">
          {local.syncOnHere
            ? "Saved on this device, and sent locked to your other devices. Nobody else can read it."
            : "Saved on this device. Sent locked to your other devices once this device is added."}
        </p>
        <FormError message={check.message ?? error} />
        <Button type="submit" variant="filled" disabled={busy}>Add Patient</Button>
      </form>
    </Dialog>
  );
}
