"use client";
/**
 * The "Add Patient" window of New Appointment (opens over it).
 *   * As MAIN: type a new patient's name and phone; the magnifying glass next to either box
 *     finds my patients by what's typed there (user, 2026-12-13: no separate search bar).
 *     Codes are for the system only: the list shows names and phones, never codes (user, 2026-12-13).
 *     A new patient needs a name AND a phone (user, 2026-12-13); both stay on my devices.
 *     A new patient who looks like one I have gets "Already in My Patients?" first.
 *   * As ASSISTANT: the patient is my partner's, and I have no names for them, so only
 *     "New patient" (they add the name on their own device).
 */
import { useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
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
  /** Which field the magnifying glass is searching my patients by, if any. */
  const [searchBy, setSearchBy] = useState<"name" | "phone" | null>(null);
  const [error, setError] = useState(errorAtStart);

  function addNew() {
    if (!name.trim() || !phone.trim()) return setError("Please write the patient's name and phone.");
    if (lookAlikes.length > 0) return setError("Is this one of your patients? Please answer above.");
    onChoose(NEW_PATIENT);
  }

  // My patients that have a name on this device (never codes: they're for the system only).
  const named = iOwnPatient
    ? choosable
        .map((c) => ({ id: c.id, name: local.byId.get(c.id)?.name ?? "", phone: local.byId.get(c.id)?.phone ?? "" }))
        .filter((r) => r.name.trim())
    : [];
  const q = (searchBy === "phone" ? phone : name).trim().toLowerCase();
  const rows = named.filter((r) => !q || (searchBy === "phone" ? r.phone : r.name).toLowerCase().includes(q));

  /** The patients found by the magnifying glass, under the field it belongs to. */
  const results = (
    <div className="flex flex-col gap-1">
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {named.length === 0 ? "No patients yet." : "No patient matches."}
        </p>
      ) : (
        <ul aria-label="My patients" className="flex max-h-48 flex-col overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
          {rows.map((r) => (
            <li key={r.id} className="border-b border-zinc-200 last:border-b-0 dark:border-zinc-700">
              <button type="button" onClick={() => onChoose(r.id)} className="w-full px-3 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800">
                <span className="block truncate text-sm font-medium">{r.name}</span>
                {r.phone && <span className="block truncate text-xs text-zinc-600 dark:text-zinc-400">{r.phone}</span>}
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
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="Add Patient" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <SearchableField
          label="Patient name"
          searchLabel="Search my patients by name"
          value={name}
          onChange={onName}
          searching={searchBy === "name"}
          onSearch={() => setSearchBy(searchBy === "name" ? null : "name")}
        />
        {searchBy === "name" && results}
        <SearchableField
          label="Phone"
          searchLabel="Search my patients by phone"
          type="tel"
          value={phone}
          onChange={onPhone}
          searching={searchBy === "phone"}
          onSearch={() => setSearchBy(searchBy === "phone" ? null : "phone")}
        />
        {searchBy === "phone" && results}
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
    </Dialog>
  );
}

/** A text box with a magnifying-glass button at its end (searches my patients by this box). */
function SearchableField({
  label,
  searchLabel,
  type = "text",
  value,
  onChange,
  searching,
  onSearch,
}: {
  label: string;
  searchLabel: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  searching: boolean;
  onSearch: () => void;
}) {
  return (
    <div className="flex gap-2">
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        aria-label={label}
        autoComplete="off"
        required
        dir={type === "tel" ? "ltr" : undefined}
        className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-300"
      />
      <button
        type="button"
        onClick={onSearch}
        aria-label={searchLabel}
        aria-pressed={searching}
        className={`flex w-11 shrink-0 items-center justify-center rounded-lg border ${
          searching
            ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
            : "border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
        }`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      </button>
    </div>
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
