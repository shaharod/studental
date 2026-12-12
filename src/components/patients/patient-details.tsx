"use client";
/**
 * One of MY patients: name and phone (from this device), the code, their appointments
 * (upcoming first, then past), and deleting the patient.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { APP_ROUTES } from "@/lib/app-routes";
import { formatVisit } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import { deleteMyPatient, type PatientPage, type PatientVisit } from "@/server/patients/patient-actions";
import { EditPatientDialog } from "./edit-patient-dialog";
import { useLocalPatients } from "./use-local-patients";

export function PatientDetails({
  patient,
  now,
  settings,
  userId,
}: {
  patient: PatientPage;
  /** The time the page was made (server time), to split upcoming from past. */
  now: string;
  settings: CalendarSettings;
  userId: string;
}) {
  const local = useLocalPatients(settings, userId);
  const saved = local.byId.get(patient.id);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string>();

  const nowMs = Date.parse(now);
  const upcoming = patient.visits.filter((v) => Date.parse(v.end) > nowMs);
  const past = patient.visits.filter((v) => Date.parse(v.end) <= nowMs).reverse(); // newest first
  const loading = !(local.ready || local.unavailable);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={APP_ROUTES.patients}
          aria-label="Back to My Patients"
          className="flex items-center gap-1 self-start text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <span aria-hidden className="text-lg leading-none">‹</span> My Patients
        </Link>
        <div className="flex flex-col gap-0.5">
          {loading ? (
            <h2 className="text-xl font-semibold">&nbsp;</h2>
          ) : saved?.name ? (
            <h2 className="text-xl font-semibold">{saved.name}</h2>
          ) : (
            <h2 className="text-xl font-semibold text-zinc-400 italic dark:text-zinc-500">No name yet</h2>
          )}
          <span className="font-mono text-sm text-zinc-600 dark:text-zinc-400" dir="ltr">{patient.code}</span>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-zinc-500 dark:text-zinc-400">Phone</dt>
          <dd>
            {saved?.phone ? (
              <a href={`tel:${saved.phone}`} className="text-blue-700 underline dark:text-blue-300" dir="ltr">
                {saved.phone}
              </a>
            ) : (
              <span className="text-zinc-400 dark:text-zinc-500">–</span>
            )}
          </dd>
        </dl>
        <div>
          <Button onClick={() => setEditing(true)} disabled={!local.ready}>Edit name and phone</Button>
        </div>
        {message && <p role="status" className="text-sm text-green-800 dark:text-green-300">{message}</p>}
      </section>

      <VisitList title="Upcoming" visits={upcoming} now={now} settings={settings} empty="No upcoming appointments." />
      <VisitList title="Past" visits={past} now={now} settings={settings} empty="No past appointments." />

      <section className="flex flex-col gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <div>
          <Button
            variant="danger"
            onClick={() => setDeleting(true)}
          >
            Delete patient
          </Button>
        </div>
        {upcoming.length > 0 && (
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            A patient with upcoming appointments can&apos;t be deleted. Cancel them on the calendar first.
          </p>
        )}
      </section>

      {editing && (
        <EditPatientDialog
          key={`${patient.id}-${saved?.updatedAt ?? 0}`}
          patientId={patient.id}
          code={patient.code}
          local={local}
          onClose={() => setEditing(false)}
          onSaved={(text) => {
            setEditing(false);
            setMessage(text);
          }}
        />
      )}
      {deleting && (
        <DeletePatientDialog
          patient={patient}
          name={saved?.name}
          backupFileOn={settings.backupFileOn}
          blocked={upcoming.length > 0}
          onDeleted={() => local.remove(patient.id)}
          onClose={() => setDeleting(false)}
        />
      )}
    </div>
  );
}

function VisitList({
  title,
  visits,
  now,
  settings,
  empty,
}: {
  title: string;
  visits: PatientVisit[];
  now: string;
  settings: CalendarSettings;
  empty: string;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">
        {title}
        {visits.length > 0 && <span className="ml-2 text-sm font-normal text-zinc-500 dark:text-zinc-400">{visits.length}</span>}
      </h3>
      {visits.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{empty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
          {visits.map((v) => (
            <li key={v.id} className="flex flex-col gap-0.5 py-2.5 text-sm">
              <span className="font-medium">{v.title ?? "No procedure"}</span>
              <span className="text-zinc-600 dark:text-zinc-400">
                {formatVisit(v.start, v.end, now, settings.timeZone, settings.formatLocale)}
                {v.partner && ` · ${v.partner.name} ${v.partner.role === "assistant" ? "assisting" : "as main"}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Asks first; then deletes the patient, their past appointments, and the name on every device. */
function DeletePatientDialog({
  patient,
  name,
  backupFileOn,
  blocked,
  onDeleted,
  onClose,
}: {
  patient: PatientPage;
  name?: string;
  backupFileOn: boolean;
  blocked: boolean;
  onDeleted: () => Promise<void>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const who = name ? `${name} (${patient.code})` : patient.code;

  return (
    <Dialog title="Delete Patient?" onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        {blocked ? (
          <p>{who} still has upcoming appointments. Cancel them on the calendar first, then delete.</p>
        ) : (
          <p>
            This deletes {who}, their past appointments, and their name and phone on all your devices. It can&apos;t be
            undone.{backupFileOn && " To keep a copy, save a backup file first."}
          </p>
        )}
        <FormError message={error} />
        <div className="flex flex-wrap gap-2">
          {!blocked && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(undefined);
                const result = await deleteMyPatient(patient.id);
                if (!result.ok) {
                  setBusy(false);
                  return setError(result.error);
                }
                await onDeleted();
                router.push(APP_ROUTES.patients);
              }}
            >
              Delete patient
            </Button>
          )}
          <Button onClick={onClose}>{blocked ? "OK" : "Keep patient"}</Button>
        </div>
      </div>
    </Dialog>
  );
}
