"use client";
/**
 * The "Add Patient" window of New Appointment (opens over it).
 *   * As MAIN: pick one of my patients (search by name, phone or code), or add a new one.
 *     A new patient needs a name AND a phone (user, 2026-12-13); both stay on my devices.
 *     A new patient who looks like one I have gets "Already in My Patients?" first.
 *   * As ASSISTANT: the patient is my partner's. Pick one of their codes, or "New patient"
 *     (they add the name on their own device).
 */
import { useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import type { findLookAlikes, LookAlikeReason } from "@/lib/patients/look-alike";
import type { PatientCode } from "@/lib/calendar/types";

export const NEW_PATIENT = "new";

type LookAlikes = ReturnType<typeof findLookAlikes>;

export function PatientPicker({
  iOwnPatient,
  partnerName,
  choosable,
  local,
  name,
  phone,
  onName,
  onPhone,
  lookAlikes,
  onNotThem,
  onChoose,
  error: errorAtStart,
  onClose,
}: {
  /** I'm the main (the patient is mine), or I assist my partner. */
  iOwnPatient: boolean;
  partnerName: string;
  /** The main member's patient codes. */
  choosable: PatientCode[];
  local: LocalPatients;
  name: string;
  phone: string;
  onName: (v: string) => void;
  onPhone: (v: string) => void;
  lookAlikes: LookAlikes;
  onNotThem: () => void;
  /** A patient id, or NEW_PATIENT. */
  onChoose: (patientId: string) => void;
  /** A message to show when the window opens (e.g. Book found a look-alike). */
  error?: string;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState(errorAtStart);

  function addNew() {
    if (!name.trim() || !phone.trim()) return setError("Please write the patient's name and phone.");
    if (lookAlikes.length > 0) return setError("Is this one of your patients? Please answer above.");
    onChoose(NEW_PATIENT);
  }

  // The main member's patients, filtered by the search (name, phone or code).
  const q = query.trim().toLowerCase();
  const rows = choosable
    .map((c) => ({ ...c, name: iOwnPatient ? local.byId.get(c.id)?.name ?? "" : "", phone: iOwnPatient ? local.byId.get(c.id)?.phone ?? "" : "" }))
    .filter((r) => !q || [r.name, r.phone, r.code].some((v) => v.toLowerCase().includes(q)));

  const list = choosable.length > 0 && (
    <div className="flex flex-col gap-2">
      {iOwnPatient && (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, phone or code"
          aria-label="Search my patients"
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">No patient matches.</p>
      ) : (
        <ul aria-label={iOwnPatient ? "My patients" : `${partnerName}'s patients`} className="flex max-h-48 flex-col overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
          {rows.map((r) => (
            <li key={r.id} className="border-b border-zinc-200 last:border-b-0 dark:border-zinc-700">
              <button type="button" onClick={() => onChoose(r.id)} className="w-full px-3 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800">
                <span className="block truncate text-sm font-medium">{r.name || r.code}</span>
                {r.name && (
                  <span className="block truncate text-xs text-zinc-600 dark:text-zinc-400">
                    {[r.phone, r.code].filter(Boolean).join(" · ")}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  if (!iOwnPatient) {
    return (
      <Dialog title="Add Patient" onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {partnerName} is the main. The patient belongs to them; they add the name on their own device.
          </p>
          <Button variant="primary" onClick={() => onChoose(NEW_PATIENT)}>New patient</Button>
          {list}
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="Add Patient" onClose={onClose}>
      <div className="flex flex-col gap-4">
        {list}
        <div className="flex flex-col gap-3 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/50">
          {choosable.length > 0 && <p className="text-sm font-semibold">New patient</p>}
          <Field label="Patient name" value={name} onChange={(e) => onName(e.target.value)} autoComplete="off" required />
          <Field label="Phone" type="tel" value={phone} onChange={(e) => onPhone(e.target.value)} autoComplete="off" dir="ltr" required />
          {lookAlikes.length > 0 && (
            <LookAlikeBox
              lookAlikes={lookAlikes}
              onUse={(id) => onChoose(id)}
              onNotThem={() => {
                onNotThem();
                setError(undefined);
              }}
            />
          )}
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {local.syncOnHere
              ? "Saved on this device, and sent locked to your other devices. Nobody else can read it."
              : "Saved only on this device. Never sent to the server."}
          </p>
          <FormError message={error} />
          <Button variant="primary" onClick={addNew}>Add Patient</Button>
        </div>
      </div>
    </Dialog>
  );
}

const REASON_TEXT: Record<LookAlikeReason, string> = {
  phone: "Same phone",
  name: "Same name",
  similarName: "Similar name",
};

/** "Already in My Patients?": pick one of the look-alikes, or say it's someone else. */
function LookAlikeBox({
  lookAlikes,
  onUse,
  onNotThem,
}: {
  lookAlikes: LookAlikes;
  onUse: (patientId: string) => void;
  onNotThem: () => void;
}) {
  return (
    <div role="group" aria-label="Already in My Patients?" className="flex flex-col gap-2 rounded-lg border border-zinc-400 bg-white p-3 dark:border-zinc-500 dark:bg-zinc-900">
      <p className="text-sm font-semibold">Already in My Patients?</p>
      <ul className="flex flex-col gap-2">
        {lookAlikes.map(({ patient, reason }) => (
          <li key={patient.patientId} className="flex items-center gap-3">
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-medium">{patient.name || "No name yet"}</p>
              <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">
                {[patient.phone, patient.code, REASON_TEXT[reason]].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Button className="shrink-0 px-3 py-1 text-sm" onClick={() => onUse(patient.patientId)}>
              Use this patient
            </Button>
          </li>
        ))}
      </ul>
      <Button className="self-start px-3 py-1 text-sm" onClick={onNotThem}>
        No, someone else
      </Button>
    </div>
  );
}
