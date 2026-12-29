"use client";
/**
 * Duplicate patients (user's design, 2026-12-13):
 *   - "Find Duplicates" on My Patients: every pair of my patients that look alike (same rules
 *     as when booking), one pair at a time. Merge them, say "Not the Same Person" (remembered,
 *     the pair doesn't come back), or skip it for now.
 *   - "Find Similar" on a patient's page: the patients that look like this one, including
 *     pairs marked "not the same" (so a wrong tap can be undone).
 * Each pair shows both patients side by side with their appointments, to help decide.
 * Merging: pick which name and which phone to keep; every appointment moves to one code
 * (the patient with more appointments) and the other patient is deleted. Can't be undone.
 *
 * The look-alike check runs here, on this device's names and phones; the server gets ids only.
 */
import { useEffect, useMemo, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormError } from "@/components/ui/form";
import { ChevronLeftIcon, ChevronRightIcon, TwinsIcon } from "@/components/ui/icons";
import { formatVisit } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import type { LocalPatient } from "@/lib/patients/backup";
import {
  findDuplicatePairs,
  findSimilar,
  pairKey,
  type LookAlikePair,
  type LookAlikeReason,
} from "@/lib/patients/look-alike";
import { listNotSamePairs, mergeMyPatients, setPatientsNotSame } from "@/server/patients/duplicate-actions";
import { listMyPatientsWithVisits, type PatientVisit } from "@/server/patients/patient-actions";
import type { LocalPatients } from "./use-local-patients";
import { useNeedsInternet } from "@/components/offline/needs-internet";

const REASON_TEXT: Record<LookAlikeReason, string> = {
  phone: "Same phone",
  name: "Same name",
  similarName: "Similar name",
};

/** What both dialogs load from the server: appointments per patient id, and the not-same pairs. */
function useDuplicateData() {
  const [visits, setVisits] = useState<Map<string, PatientVisit[]> | null>(null);
  const [notSame, setNotSame] = useState<Set<string> | null>(null);
  const [error, setError] = useState<string>();
  /** When the dialog opened: splits upcoming from past appointments. */
  const [now] = useState(() => new Date().toISOString());
  /** Bumped after a merge, to load the appointments again (they moved to the kept patient). */
  const [version, setVersion] = useState(0);
  useEffect(() => {
    Promise.all([listMyPatientsWithVisits(), listNotSamePairs()]).then(([v, n]) => {
      if (!v.ok) return setError(v.error);
      if (!n.ok) return setError(n.error);
      setVisits(new Map(v.data.map((p) => [p.id, p.visits])));
      setNotSame(new Set(n.data.map(([a, b]) => pairKey(a, b))));
    });
  }, [version]);
  const reload = () => setVersion((v) => v + 1);
  return { visits, notSame, setNotSame, error, now, reload };
}

/** "Find Duplicates" (My Patients): look-alike pairs among my patients, one at a time. */
export function FindDuplicatesDialog({
  settings,
  local,
  myIds,
  onClose,
}: {
  settings: CalendarSettings;
  local: LocalPatients;
  /** Ids of my patients as the server lists them (names on this device for others are ignored). */
  myIds: Set<string>;
  onClose: () => void;
}) {
  const { visits, notSame, setNotSame, error, now, reload } = useDuplicateData();
  /** Pairs skipped for now (shown again next time). */
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<string>();
  /** At least one pair was decided or skipped in this dialog. */
  const [checkedSome, setCheckedSome] = useState(false);
  const mine = useMemo(() => local.patients.filter((p) => myIds.has(p.patientId)), [local.patients, myIds]);
  const pairs = useMemo(
    () => (notSame ? findDuplicatePairs(mine, notSame, settings.lookAlike) : []),
    [mine, notSame, settings.lookAlike],
  );
  const left = pairs.filter((p) => !skipped.has(pairKey(p.a.patientId, p.b.patientId)));
  const pair = left[0];

  return (
    <Dialog title="Find Duplicates" onClose={onClose}>
      <div className="flex flex-col gap-4 text-subhead text-ink">
        <FormError message={error} />
        {done && <p role="status" className="text-ink-2">{done}</p>}
        {!error && (!visits || !notSame) && <p className="text-ink-2">Looking…</p>}
        {visits && notSame && !pair && (
          <>
            <p>{checkedSome ? "That's all for now." : "No look-alike patients found."}</p>
            <Button variant="tinted" className="self-start" onClick={onClose}>Close</Button>
          </>
        )}
        {visits && notSame && pair && (
          <>
            <p className="text-ink-2">
              {left.length === 1 ? "1 pair" : `${left.length} pairs`} to check. Are these the same person?
            </p>
            <PairReview
              key={pairKey(pair.a.patientId, pair.b.patientId)}
              pair={pair}
              visits={visits}
              markedNotSame={false}
              now={now}
              settings={settings}
              local={local}
              onSkip={() => {
                setSkipped((prev) => new Set([...prev, pairKey(pair.a.patientId, pair.b.patientId)]));
                setCheckedSome(true);
              }}
              onMarked={(marked) => {
                setCheckedSome(true);
                setNotSame((prev) => toggled(prev!, pairKey(pair.a.patientId, pair.b.patientId), marked));
                setDone(undefined);
              }}
              onMerged={(kept) => {
                setCheckedSome(true);
                setDone(`Merged into ${kept.code}.`);
                reload();
              }}
            />
          </>
        )}
      </div>
    </Dialog>
  );
}

/** "Find Similar" (a patient's page): my patients that look like this one, marked pairs too. */
export function FindSimilarDialog({
  self,
  settings,
  local,
  myIds,
  onClose,
  onMerged,
}: {
  self: LocalPatient;
  settings: CalendarSettings;
  local: LocalPatients;
  myIds: Set<string>;
  onClose: () => void;
  /** After a merge: the patient that was kept (it may be the other one). */
  onMerged: (kept: LocalPatient) => void;
}) {
  const { visits, notSame, setNotSame, error, now } = useDuplicateData();
  const [open, setOpen] = useState<string | null>(null);
  const similar = useMemo(
    () => findSimilar(self, local.patients.filter((p) => myIds.has(p.patientId)), settings.lookAlike),
    [self, local.patients, myIds, settings.lookAlike],
  );
  const chosen = similar.find((s) => s.patient.patientId === open);

  return (
    <Dialog title="Find Similar" onClose={onClose}>
      <div className="flex flex-col gap-4 text-subhead text-ink">
        <FormError message={error} />
        {!error && (!visits || !notSame) && <p className="text-ink-2">Looking…</p>}
        {visits && notSame && !chosen && (
          similar.length === 0 ? (
            <>
              <EmptyState icon={<TwinsIcon />} title="No Similar Patients" text="No patients look like this one." />
              <Button variant="tinted" onClick={onClose}>Close</Button>
            </>
          ) : (
            <ul className="flex flex-col">
              {similar.map(({ patient, reason }) => (
                <li key={patient.patientId} className="relative after:absolute after:inset-x-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden">
                  <button type="button" onClick={() => setOpen(patient.patientId)} className="flex w-full items-center gap-3 py-3 text-start">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-medium">{patient.name || "No name yet"}</span>
                      <span className="text-footnote text-ink-2">
                        {[patient.phone, patient.code, REASON_TEXT[reason]].filter(Boolean).join(" · ")}
                        {notSame.has(pairKey(self.patientId, patient.patientId)) && " · You said: not the same"}
                      </span>
                    </span>
                    <span aria-hidden className="sd-flip-rtl text-ink-3"><ChevronRightIcon size={16} /></span>
                  </button>
                </li>
              ))}
            </ul>
          )
        )}
        {visits && notSame && chosen && (
          <>
            <button type="button" onClick={() => setOpen(null)} className="sd-press flex min-h-11 items-center gap-1 self-start text-accent">
              <span aria-hidden className="sd-flip-rtl"><ChevronLeftIcon size={16} /></span> All similar
            </button>
            <PairReview
              key={chosen.patient.patientId}
              pair={{ a: self, b: chosen.patient, reason: chosen.reason }}
              visits={visits}
              markedNotSame={notSame.has(pairKey(self.patientId, chosen.patient.patientId))}
              now={now}
              settings={settings}
              local={local}
              onMarked={(marked) => {
                setNotSame((prev) => toggled(prev!, pairKey(self.patientId, chosen.patient.patientId), marked));
                setOpen(null);
              }}
              onMerged={onMerged}
            />
          </>
        )}
      </div>
    </Dialog>
  );
}

function toggled(set: Set<string>, key: string, on: boolean): Set<string> {
  const next = new Set(set);
  if (on) next.add(key);
  else next.delete(key);
  return next;
}

/**
 * One pair, side by side, with their appointments. Merge (then pick the name and phone),
 * Not the Same Person (or undo that mark), or skip.
 */
function PairReview({
  pair,
  visits,
  markedNotSame,
  now,
  settings,
  local,
  onSkip,
  onMarked,
  onMerged,
}: {
  pair: LookAlikePair;
  visits: Map<string, PatientVisit[]>;
  markedNotSame: boolean;
  now: string;
  settings: CalendarSettings;
  local: LocalPatients;
  onSkip?: () => void;
  onMarked: (notSame: boolean) => void;
  onMerged: (kept: LocalPatient) => void;
}) {
  const { guard } = useNeedsInternet();
  const [merging, setMerging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { a, b } = pair;

  async function mark(notSame: boolean) {
    setBusy(true);
    setError(undefined);
    const result = await setPatientsNotSame(a.patientId, b.patientId, notSame);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onMarked(notSame);
  }

  if (merging) {
    return (
      <MergeStep
        a={a}
        b={b}
        visits={visits}
        local={local}
        onBack={() => setMerging(false)}
        onMerged={onMerged}
      />
    );
  }

  return (
    <div role="group" aria-label="Look-alike patients" className="flex flex-col gap-3">
      <p className="text-footnote font-medium text-ink-2">{REASON_TEXT[pair.reason]}</p>
      <div className="grid grid-cols-2 gap-2">
        <PatientCard patient={a} visits={visits.get(a.patientId) ?? []} now={now} settings={settings} />
        <PatientCard patient={b} visits={visits.get(b.patientId) ?? []} now={now} settings={settings} />
      </div>
      {markedNotSame && <p className="text-ink-2">You said these are not the same person.</p>}
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <Button variant="filled" onClick={() => setMerging(true)} {...guard("Merge…", busy)}>Merge…</Button>
        {markedNotSame ? (
          <Button variant="tinted" onClick={() => mark(false)} {...guard("Undo “not the same”", busy)}>Undo &ldquo;not the same&rdquo;</Button>
        ) : (
          <Button variant="tinted" onClick={() => mark(true)} {...guard("Not the same person", busy)}>Not the same person</Button>
        )}
        {onSkip && <Button variant="plain" className="w-full" disabled={busy} onClick={onSkip}>Skip for now</Button>}
      </div>
    </div>
  );
}

/** One patient of a pair: name, phone, code, and a summary of their appointments. */
function PatientCard({
  patient,
  visits,
  now,
  settings,
}: {
  patient: LocalPatient;
  visits: PatientVisit[];
  now: string;
  settings: CalendarSettings;
}) {
  const nowMs = Date.parse(now);
  const upcoming = visits.filter((v) => Date.parse(v.end) > nowMs);
  const past = visits.filter((v) => Date.parse(v.end) <= nowMs);
  const next = upcoming[0];
  const last = past.at(-1);
  const procedures = [...new Set(visits.map((v) => v.title).filter((t): t is string => Boolean(t)))];
  const when = (v: PatientVisit) => formatVisit(v.start, v.end, now, settings.timeZone, settings.formatLocale);

  return (
    <div aria-label={`Patient ${patient.code}`} className="flex min-w-0 flex-col gap-1 rounded-field bg-surface-2 p-3 text-footnote">
      <p className="truncate text-subhead font-semibold">{patient.name || "No name yet"}</p>
      <p className="truncate"><bdi dir="ltr">{patient.phone || "No phone"}</bdi></p>
      <p className="font-mono text-ink-2"><bdi dir="ltr">{patient.code}</bdi></p>
      <p className="mt-1">{upcoming.length} upcoming · {past.length} past</p>
      {next && <p className="text-ink-2">Next: {when(next)}</p>}
      {last && <p className="text-ink-2">Last: {when(last)}</p>}
      {procedures.length > 0 && <p className="text-ink-2">{procedures.join(", ")}</p>}
    </div>
  );
}

/**
 * Pick the name and phone to keep, then merge. The patient with more appointments keeps its
 * code (so fewer appointments change code); the other one is deleted.
 */
function MergeStep({
  a,
  b,
  visits,
  local,
  onBack,
  onMerged,
}: {
  a: LocalPatient;
  b: LocalPatient;
  visits: Map<string, PatientVisit[]>;
  local: LocalPatients;
  onBack: () => void;
  onMerged: (kept: LocalPatient) => void;
}) {
  const { guard } = useNeedsInternet();
  const count = (p: LocalPatient) => visits.get(p.patientId)?.length ?? 0;
  const [keep, drop] = count(b) > count(a) ? [b, a] : [a, b];
  const names = unique([keep.name, drop.name]);
  const phones = unique([keep.phone, drop.phone]);
  const [name, setName] = useState(names[0] ?? "");
  const [phone, setPhone] = useState(phones[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const moving = count(drop);
  const partnerToo = (visits.get(drop.patientId) ?? []).some((v) => v.partner !== null);

  async function merge() {
    setBusy(true);
    setError(undefined);
    const result = await mergeMyPatients(keep.patientId, drop.patientId);
    if (!result.ok) {
      setBusy(false);
      return setError(result.error);
    }
    // The server never sees names: the kept name and phone are saved here (and synced, locked).
    await local.save({ patientId: keep.patientId, code: keep.code, name, phone });
    await local.remove(drop.patientId);
    setBusy(false);
    onMerged({ ...keep, name, phone });
  }

  return (
    <div role="group" aria-label="Merge patients" className="flex flex-col gap-4">
      {names.length > 1 && <Pick label="Name to keep" options={names} value={name} onChange={setName} />}
      {phones.length > 1 && <Pick label="Phone to keep" options={phones} value={phone} onChange={setPhone} />}
      <p>
        One patient remains, <span className="font-mono" dir="ltr">{keep.code}</span>.{" "}
        {moving === 0
          ? `${drop.code} has no appointments; it will be deleted.`
          : `${moving === 1 ? "1 appointment moves" : `${moving} appointments move`} to it from ${drop.code}, which will be deleted.`}
        {partnerToo && " Your partner will see the new code on shared appointments."}
      </p>
      <p className="font-medium">This can&apos;t be undone.</p>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <Button variant="destructive" onClick={merge} {...guard("Merge patients", busy)}>Merge patients</Button>
        <Button variant="tinted" disabled={busy} onClick={onBack}>Back</Button>
      </div>
    </div>
  );
}

/** Distinct filled-in values (an empty name or phone is never offered over a filled one). */
function unique(values: string[]): string[] {
  const trimmed = values.map((v) => v.trim());
  const filled = [...new Set(trimmed.filter(Boolean))];
  return filled.length > 0 ? filled : [""];
}

function Pick({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1 font-medium">{label}</legend>
      {options.map((o) => (
        <label key={o} className="flex min-h-11 items-center gap-3 text-body">
          <input type="radio" className="h-5 w-5 accent-accent scheme-light-dark" name={label} checked={value === o} onChange={() => onChange(o)} />
          <span dir="auto">{o}</span>
        </label>
      ))}
    </fieldset>
  );
}
