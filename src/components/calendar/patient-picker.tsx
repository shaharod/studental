"use client";
/**
 * The patient in New Appointment (redesign 2).
 *  - PatientRow: a row with a drop-down: a search box (name or phone), my patients, and "New Patient".
 *    Codes are for the system only: the list shows names and phones, never codes (user, 2026-12-13).
 *    A phone browser has no names: there it lists codes, and a new patient needs the installed app.
 *  - NewPatientWindow: opens over New Appointment for a new patient. A name AND a phone are required
 *    (user, 2026-12-13); both stay on my devices. One who looks like a patient I have gets
 *    "Already in My Patients?" first.
 * As ASSISTANT the patient is my partner's, and I have no names for them: the row only says
 * "New patient of Lexie" (they add the name on their own device).
 */
import { useId, useState } from "react";
import { NamesInApp } from "@/components/devices/names-in-app";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, ROW_PRESS } from "@/components/ui/button";
import { FieldGroup, FieldRow } from "@/components/ui/field-row";
import { RequiredMark } from "@/components/ui/form";
import { Icon } from "@/components/ui/icons";
import { scrollToOpened, useEscapeToClose } from "@/components/ui/open-list";
import { Window } from "@/components/ui/window";
import type { PatientCode } from "@/lib/calendar/types";
import { initials } from "@/lib/greeting";
import { useT } from "@/lib/i18n/client";
import type { findLookAlikes } from "@/lib/patients/look-alike";
import { WindowError } from "./window-parts";

export const NEW_PATIENT = "new";

type LookAlikes = ReturnType<typeof findLookAlikes>;

/** The round picture of a person: their initials, or a person when there is no name. */
export function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-accent-tint font-semibold text-link ${large ? "h-10 w-10 text-base" : "h-8 w-8 text-footnote"}`}>
      {initials(name) || <Icon name="person" size={large ? 20 : 16} />}
    </span>
  );
}

export function PatientRow({
  chosen,
  chosenId,
  iOwnPatient,
  choosable,
  local,
  disabled,
  onChoose,
  onNew,
}: {
  /** The patient chosen, as shown in the row; null = none yet. */
  chosen: { main: string; sub: string } | null;
  chosenId: string;
  /** I'm the main (the patient is mine), or I assist my partner. */
  iOwnPatient: boolean;
  /** The main member's patient codes. */
  choosable: PatientCode[];
  local: LocalPatients;
  /** My patients aren't loaded yet. */
  disabled: boolean;
  onChoose: (patientId: string) => void;
  /** "New Patient" was tapped. */
  onNew: () => void;
}) {
  const T = useT().calendar;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const listId = useId();
  const { codesOnly } = local;
  useEscapeToClose(open, () => setOpen(false));

  const shown = chosen ? (
    <span className="sd-press-text sd-press-start flex min-w-0 items-center gap-2.5">
      <Avatar name={iOwnPatient && !codesOnly ? chosen.main : ""} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{codesOnly ? <bdi>{chosen.main}</bdi> : chosen.main}</span>
        {chosen.sub && <span className="truncate text-caption text-ink-2 group-aria-expanded:text-on-accent">{chosen.sub}</span>}
      </span>
    </span>
  ) : (
    <span className="sd-press-text sd-press-start text-ink-2 group-aria-expanded:text-on-accent">{T.patient}{!open && <RequiredMark />}</span>
  );

  if (!iOwnPatient) {
    return (
      <FieldRow icon="person" label={T.patient}>
        <div role="group" aria-label={T.patient} className="flex min-h-14 min-w-0 flex-1 items-center text-body">{shown}</div>
      </FieldRow>
    );
  }

  // My patients that have a name on this device (never codes: they're for the system only); a phone browser: the codes.
  const named = choosable
    .map((c) => ({ id: c.id, name: codesOnly ? c.code : (local.byId.get(c.id)?.name ?? ""), phone: local.byId.get(c.id)?.phone ?? "" }))
    .filter((r) => r.name.trim());
  const q = search.trim().toLowerCase();
  const rows = named.filter((r) => !q || r.name.toLowerCase().includes(q) || r.phone.includes(q));

  return (
    <>
      <FieldRow icon="person" label={T.patient}>
        <button
          type="button"
          aria-label={chosen ? `${T.patient}: ${chosen.main}` : T.patient}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          data-required-missing={!chosen || undefined}
          disabled={disabled}
          onClick={() => setOpen(!open)}
          className={`${ROW_PRESS} group -mx-2 my-1 flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-2 text-start text-body text-ink disabled:opacity-50`}
        >
          {shown}
          <Icon name="upDown" size={16} className="text-ink-3 group-aria-expanded:text-on-accent" />
        </button>
      </FieldRow>
      {open && (
        <div ref={scrollToOpened} className="scroll-mb-4 border-t-[0.5px] border-separator px-3.5 pb-1">
          {named.length > 0 && (
            <label className="mt-2 mb-1.5 flex h-9 items-center gap-2 rounded-field bg-fill px-2.5 text-ink-2">
              <Icon name="search" size={16} />
              <input type="search" aria-label={T.searchMyPatients} placeholder={T.search} value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" className="sd-plain-input" />
            </label>
          )}
          {rows.length === 0 ? (
            <p className="py-2.5 text-subhead text-ink-2">{named.length === 0 ? T.noPatientsYet : T.noPatientMatch}</p>
          ) : (
            <div role="listbox" id={listId} aria-label={T.myPatientsList} className="max-h-56 overflow-y-auto">
              {rows.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="option"
                  aria-selected={r.id === chosenId}
                  onClick={() => {
                    onChoose(r.id);
                    setOpen(false);
                  }}
                  className={`${ROW_PRESS} flex min-h-12 w-full items-center gap-3 border-separator text-start text-body text-ink not-first:border-t-[0.5px]`}
                >
                  <Avatar name={codesOnly ? "" : r.name} />
                  <span className="sd-press-text sd-press-start flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{codesOnly ? <bdi dir="ltr">{r.name}</bdi> : r.name}</span>
                    {r.phone && <span className="truncate text-caption text-ink-2"><bdi dir="ltr">{r.phone}</bdi></span>}
                  </span>
                  <span className="flex w-5 shrink-0 text-link">{r.id === chosenId && <Icon name="check" size={18} weight={2.2} />}</span>
                </button>
              ))}
            </div>
          )}
          <NamesInApp className="border-t-[0.5px] border-separator py-3" />
          {(!codesOnly || local.namesOff) && <button
            type="button"
            onClick={() => {
              setOpen(false);
              onNew();
            }}
            className={`${ROW_PRESS} flex min-h-12 w-full items-center gap-3 border-t-[0.5px] border-separator text-start text-body font-semibold text-link`}
          >
            <span className="flex w-8 justify-center"><Icon name="personPlus" size={20} /></span>
            <span className="sd-press-text sd-press-start">{T.newPatient}</span>
          </button>}
        </div>
      )}
    </>
  );
}

export function NewPatientWindow({
  syncOnHere,
  name,
  phone,
  onName,
  onPhone,
  lookAlikes,
  onChoose,
  onClose,
}: {
  syncOnHere: boolean;
  name: string;
  phone: string;
  onName: (v: string) => void;
  onPhone: (v: string) => void;
  lookAlikes: LookAlikes;
  /** A patient id, or NEW_PATIENT. */
  onChoose: (patientId: string) => void;
  onClose: () => void;
}) {
  const tt = useT();
  const T = tt.calendar;
  const [error, setError] = useState<string>();

  function addNew() {
    if (!name.trim() || !phone.trim()) return setError(tt.common.requiredMissing);
    onChoose(NEW_PATIENT);
  }

  return (
    <Window title={T.addPatient} onClose={onClose} done={{ label: T.addPatient, onClick: addNew }}>
      <WindowError message={error} />
      <PatientDetails name={name} phone={phone} onName={onName} onPhone={onPhone} required note={syncOnHere ? T.savedSynced : T.savedNotYet} />
      {lookAlikes.length > 0 && <LookAlikeBox lookAlikes={lookAlikes} onUse={onChoose} />}
    </Window>
  );
}

/** A patient's name and phone as two rows (also in Edit Appointment). */
export function PatientDetails({
  name,
  phone,
  onName,
  onPhone,
  required = false,
  note,
}: {
  name: string;
  phone: string;
  onName: (v: string) => void;
  onPhone: (v: string) => void;
  required?: boolean;
  note: string;
}) {
  const T = useT().calendar;
  return (
    <FieldGroup note={note}>
      <FieldRow icon="person" label={T.patientName}>
        <input aria-label={T.patientName} placeholder={T.patientName} value={name} onChange={(e) => onName(e.target.value)} autoComplete="off" required={required} className="sd-plain-input rounded-md" />
        {required && <RequiredMark />}
      </FieldRow>
      <FieldRow icon="phone" label={T.phone}>
        {/* A number reads left-to-right; in Hebrew it still starts next to its icon. */}
        <input type="tel" aria-label={T.phone} placeholder={T.phone} value={phone} onChange={(e) => onPhone(e.target.value)} autoComplete="off" required={required} dir="ltr" className="sd-plain-input rounded-md rtl:text-end" />
        {required && <RequiredMark />}
      </FieldRow>
    </FieldGroup>
  );
}

/**
 * "Already in My Patients?": pick one of the look-alikes. Not picking one = someone else.
 * Also on My Patients' Add Patient, where the button opens that patient instead.
 */
export function LookAlikeBox({
  lookAlikes,
  onUse,
  useLabel,
}: {
  lookAlikes: LookAlikes;
  onUse: (patientId: string) => void;
  useLabel?: string;
}) {
  const tt = useT();
  const T = tt.calendar;
  return (
    <div role="group" aria-label={T.alreadyIn} className="flex flex-col gap-2 rounded-xl bg-surface p-3.5 text-ink">
      <p className="text-subhead font-semibold">{T.alreadyIn}</p>
      <ul className="flex flex-col gap-2">
        {lookAlikes.map(({ patient, reason }) => (
          <li key={patient.patientId} className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-subhead font-medium">{patient.name || T.noNameYet}</p>
              <p className="truncate text-footnote text-ink-2">
                {[patient.phone, patient.code, T.lookAlike[reason]].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Button variant="tinted" size="small" className="shrink-0 self-center" onClick={() => onUse(patient.patientId)}>
              {useLabel ?? T.usePatient}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
