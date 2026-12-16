"use client";
/**
 * One of MY patients: name and phone (from this device), the code, their appointments
 * (upcoming first, then past; tap one for its details, cancel an upcoming one), and deleting
 * the patient (with their upcoming appointments, after asking).
 * Send Booking Link (M2-F): a link the patient opens to pick a time; their links listed below it.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { PencilIcon, TrashIcon, TwinsIcon } from "@/components/ui/icons";
import { APP_ROUTES, calendarFocusRoute, patientRoute } from "@/lib/app-routes";
import { formatDay, formatDuration, formatVisit, minutesBetween } from "@/lib/calendar/time";
import type { CalendarSettings, Person } from "@/lib/calendar/types";
import { cancelAppointment, listPatientCodes } from "@/server/calendar/actions";
import { deleteMyPatient, type PatientPage, type PatientVisit } from "@/server/patients/patient-actions";
import { LinkList } from "@/components/booking/link-list";
import { SendLinkDialog } from "@/components/booking/send-link-dialog";
import { FindSimilarDialog } from "./duplicates";
import { EditPatientDialog } from "./edit-patient-dialog";
import { useLocalPatients } from "./use-local-patients";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { withOfflineCopy } from "@/lib/offline/copy";
import { PATIENT_COPIES } from "./offline-keys";

/** Where the top back link goes: My Patients, unless the page was opened from Home. */
const MY_PATIENTS = { href: APP_ROUTES.patients, label: "My Patients" };

/** The icon buttons in the card's corner, all the same size (44 × 44). */
const iconBtnBase = "inline-flex h-11 min-w-11 items-center justify-center rounded-md disabled:opacity-50";
const iconBtn = `${iconBtnBase} text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800`;

export function PatientDetails({
  patient,
  now,
  settings,
  userId,
  partners,
  back = MY_PATIENTS,
}: {
  back?: { href: string; label: string };
  /** My partners ("With" on Send Booking Link). */
  partners: Person[];
  patient: PatientPage;
  /** The time the page was made (server time), to split upcoming from past. */
  now: string;
  settings: CalendarSettings;
  userId: string;
}) {
  const { guard } = useNeedsInternet();
  const router = useRouter();
  const local = useLocalPatients(settings, userId);
  const saved = local.byId.get(patient.id);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [findingSimilar, setFindingSimilar] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  /** Bumped to load the booking links again. */
  const [linksVersion, setLinksVersion] = useState(0);
  /** Ids of all my patients (for Find Similar), loaded once. */
  const [myIdList, setMyIdList] = useState<string[] | null>(null);
  useEffect(() => {
    // Through the device copy (O1), the same one My Patients keeps.
    withOfflineCopy(userId, PATIENT_COPIES.codes, listPatientCodes).then(
      (r) => r.ok && setMyIdList(r.data.filter((c) => c.ownerUserId === userId).map((c) => c.id)),
    );
  }, [userId]);
  const myIds = useMemo(() => new Set(myIdList ?? []), [myIdList]);
  const [message, setMessage] = useState<string>();
  /** The appointment whose details are open, and whether it's still upcoming. */
  const [visit, setVisit] = useState<{ v: PatientVisit; upcoming: boolean } | null>(null);

  const nowMs = Date.parse(now);
  const upcoming = patient.visits.filter((v) => Date.parse(v.end) > nowMs);
  const past = patient.visits.filter((v) => Date.parse(v.end) <= nowMs).reverse(); // newest first
  const loading = !(local.ready || local.unavailable);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={back.href}
          aria-label={`Back to ${back.label}`}
          className="flex items-center gap-1 self-start text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <span aria-hidden className="text-lg leading-none">‹</span> {back.label}
        </Link>
      </div>

      {/* The patient's card: name, code and phone, with Edit, Find Similar and Delete in its corner. */}
      <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            {loading ? (
              <h2 className="text-xl font-semibold">&nbsp;</h2>
            ) : saved?.name ? (
              <h2 className="text-xl font-semibold break-words">{saved.name}</h2>
            ) : (
              <h2 className="text-xl font-semibold text-zinc-400 italic dark:text-zinc-500">No name yet</h2>
            )}
            {/* The code is for the app (matching across devices), not for the user: small and faded. */}
            <span className="font-mono text-xs text-zinc-400 dark:text-zinc-500" dir="ltr">{patient.code}</span>
          </div>
          <div className="-me-2 -mt-1 flex shrink-0 items-center">
            <button
              type="button"
              aria-label="Edit name and phone"
              title="Edit name and phone"
              onClick={() => setEditing(true)}
              className={iconBtn}
              // Works offline too (O2): the name is saved on this device; with sync on it's sent later.
              disabled={!local.ready}
            >
              <PencilIcon />
            </button>
            {/* Icon + word, both small, in the same height as the plain icons next to it. */}
            <button
              type="button"
              onClick={() => setFindingSimilar(true)}
              className={`${iconBtn} flex-col gap-0.5 px-1`}
              {...guard("Find Similar", !local.ready || !myIdList)}
            >
              <TwinsIcon size={16} />
              <span className="text-[9px] leading-none whitespace-nowrap">Find Similar</span>
            </button>
            <button
              type="button"
              aria-label="Delete patient"
              title="Delete patient"
              onClick={() => setDeleting(true)}
              {...guard("Delete patient")}
              className={`${iconBtnBase} text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950`}
            >
              <TrashIcon />
            </button>
          </div>
        </div>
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
      </section>
      {message && <p role="status" className="-mt-3 text-sm text-green-800 dark:text-green-300">{message}</p>}

      <Button variant="primary" className="self-start" onClick={() => setSendingLink(true)} {...guard("Send Booking Link", loading)}>
        Send Booking Link
      </Button>
      <LinkList
        userId={userId}
        patientId={patient.id}
        reload={linksVersion}
        now={now}
        settings={settings}
        onCancelled={() => {
          setMessage("Link cancelled.");
          router.refresh(); // a waiting request on it is gone
        }}
      />

      <VisitList
        title="Upcoming"
        visits={upcoming}
        now={now}
        settings={settings}
        empty="No upcoming appointments."
        onOpen={(v) => setVisit({ v, upcoming: true })}
      />
      <VisitList
        title="Past"
        visits={past}
        now={now}
        settings={settings}
        empty="No past appointments."
        onOpen={(v) => setVisit({ v, upcoming: false })}
      />

      {sendingLink && (
        <SendLinkDialog
          patientId={patient.id}
          name={saved?.name}
          phone={saved?.phone}
          patientNames={[...local.names.values()]}
          partners={partners}
          settings={settings}
          onClose={() => setSendingLink(false)}
          onCreated={() => setLinksVersion((n) => n + 1)}
        />
      )}
      {editing && (
        <EditPatientDialog
          key={`${patient.id}-${saved?.updatedAt ?? 0}`}
          patientId={patient.id}
          code={patient.code}
          local={local}
          lookAlike={settings.lookAlike}
          onClose={() => setEditing(false)}
          onSaved={(text) => {
            setEditing(false);
            setMessage(text);
          }}
        />
      )}
      {findingSimilar && (
        <FindSimilarDialog
          self={saved ?? { patientId: patient.id, code: patient.code, name: "", phone: "", updatedAt: 0 }}
          settings={settings}
          local={local}
          myIds={myIds}
          onClose={() => setFindingSimilar(false)}
          onMerged={(kept) => {
            setFindingSimilar(false);
            setMessage(`Merged into ${kept.code}.`);
            // This patient may be the one that was merged away: go to the one that remains.
            if (kept.patientId === patient.id) router.refresh();
            else router.replace(patientRoute(kept.code));
          }}
        />
      )}
      {visit && (
        <VisitDialog
          visit={visit.v}
          upcoming={visit.upcoming}
          patientCode={patient.code}
          patientName={saved?.name}
          now={now}
          settings={settings}
          onClose={() => setVisit(null)}
          onCancelled={() => {
            setVisit(null);
            setMessage("Appointment cancelled.");
            router.refresh(); // load the patient's appointments again
          }}
        />
      )}
      {deleting && (
        <DeletePatientDialog
          patient={patient}
          name={saved?.name}
          upcoming={upcoming}
          now={now}
          settings={settings}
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
  onOpen,
}: {
  title: string;
  visits: PatientVisit[];
  now: string;
  settings: CalendarSettings;
  empty: string;
  onOpen: (v: PatientVisit) => void;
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
        <ul className="flex flex-col">
          {visits.map((v) => (
            <li key={v.id} className="relative after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700">
              <button type="button" onClick={() => onOpen(v)} className="flex w-full items-center gap-3 py-2.5 text-left text-sm">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">{v.title ?? "No procedure"}</span>
                  <span className="text-zinc-600 dark:text-zinc-400">
                    {formatVisit(v.start, v.end, now, settings.timeZone, settings.formatLocale)}
                    {v.partner && ` · ${v.partner.name} ${v.partner.role === "assistant" ? "assisting" : "as main"}`}
                  </span>
                </span>
                <span aria-hidden className="text-xl text-zinc-400 dark:text-zinc-500">›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * One appointment's plain facts: when, the patient, who was in it, who booked it.
 * Nothing medical. Upcoming ones link to the calendar, where they can be changed.
 */
function VisitDialog({
  visit: v,
  upcoming,
  patientCode,
  patientName,
  now,
  settings,
  onClose,
  onCancelled,
}: {
  visit: PatientVisit;
  upcoming: boolean;
  patientCode: string;
  patientName?: string;
  now: string;
  settings: CalendarSettings;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const { guard } = useNeedsInternet();
  const role = (r: "main" | "assistant") => (r === "main" ? "Main" : "Assisting");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function cancel() {
    setBusy(true);
    setError(undefined);
    const r = await cancelAppointment(v.id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onCancelled();
  }

  return (
    <Dialog title={v.title ?? "No procedure"} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-zinc-500 dark:text-zinc-400">When</dt>
          <dd>
            {formatVisit(v.start, v.end, now, settings.timeZone, settings.formatLocale)} (
            {formatDuration(minutesBetween(v.start, v.end))})
          </dd>
          <dt className="text-zinc-500 dark:text-zinc-400">Patient</dt>
          <dd>
            {patientName && <>{patientName} · </>}
            <span className="font-mono" dir="ltr">{patientCode}</span>
          </dd>
          <dt className="text-zinc-500 dark:text-zinc-400">You</dt>
          <dd>{role(v.myRole)}</dd>
          <dt className="text-zinc-500 dark:text-zinc-400">Partner</dt>
          <dd>{v.partner ? `${v.partner.name}, ${role(v.partner.role).toLowerCase()}` : "No partner"}</dd>
          <dt className="text-zinc-500 dark:text-zinc-400">Booked</dt>
          <dd>
            {formatDay(v.bookedAt, now, settings.timeZone, settings.formatLocale)}, by {v.bookedBy === "me" ? "you" : v.bookedBy}
          </dd>
        </dl>
        {upcoming && (
          <Link
            href={calendarFocusRoute(v.id, v.start, patientCode)}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-center font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            Show in Calendar
          </Link>
        )}
        {upcoming && v.mine && (
          <>
            <FormError message={error} />
            {confirmCancel ? (
              <div className="flex gap-2">
                <Button variant="danger" className="flex-1" onClick={cancel} {...guard("Yes, cancel it", busy)}>Yes, cancel it</Button>
                <Button className="flex-1" onClick={() => setConfirmCancel(false)}>Keep it</Button>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setConfirmCancel(true)} {...guard("Cancel appointment")}>Cancel appointment</Button>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

/**
 * Asks first; then deletes the patient, their appointments, and the name on every device.
 * Upcoming appointments are listed and cancelled in the same step (also off my partner's
 * calendar). One my partner owns blocks the delete: I never cancel my partner's appointment.
 */
function DeletePatientDialog({
  patient,
  name,
  upcoming,
  now,
  settings,
  onDeleted,
  onClose,
}: {
  patient: PatientPage;
  name?: string;
  upcoming: PatientVisit[];
  now: string;
  settings: CalendarSettings;
  onDeleted: () => Promise<void>;
  onClose: () => void;
}) {
  const { guard } = useNeedsInternet();
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const who = name ? `${name} (${patient.code})` : patient.code;
  const partnersOwn = upcoming.some((v) => !v.mine);
  const partner = upcoming.find((v) => v.partner)?.partner?.name;

  return (
    <Dialog title="Delete Patient?" onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        {partnersOwn ? (
          <p>
            Your partner has an upcoming appointment with {who}, so it can&apos;t be deleted yet. Ask your partner to
            cancel it first.
          </p>
        ) : (
          <>
            {upcoming.length > 0 && (
              <>
                <p>
                  {upcoming.length === 1 ? "They have 1 upcoming appointment:" : `They have ${upcoming.length} upcoming appointments:`}
                </p>
                <ul className="flex list-disc flex-col gap-0.5 ps-5">
                  {upcoming.map((v) => (
                    <li key={v.id}>
                      {v.title ?? "No procedure"}, {formatVisit(v.start, v.end, now, settings.timeZone, settings.formatLocale)}
                    </li>
                  ))}
                </ul>
                <p>
                  {upcoming.length === 1 ? "It will be cancelled" : "They will be cancelled"}
                  {partner ? ` and removed from ${partner}'s calendar too.` : "."}
                </p>
              </>
            )}
            <p>
              This deletes {who}, their past appointments, and their name and phone on all your devices. It can&apos;t be
              undone.{settings.backupFileOn && " To keep a copy, save a backup file first."}
            </p>
          </>
        )}
        <FormError message={error} />
        <div className="flex flex-wrap gap-2">
          {!partnersOwn && (
            <Button
              variant="danger"
              {...guard(upcoming.length > 0 ? "Cancel appointments and delete" : "Delete patient", busy)}
              onClick={async () => {
                setBusy(true);
                setError(undefined);
                const result = await deleteMyPatient(patient.id, upcoming.length > 0);
                if (!result.ok) {
                  setBusy(false);
                  return setError(result.error);
                }
                await onDeleted();
                router.push(APP_ROUTES.patients);
              }}
            >
              {upcoming.length > 0 ? "Cancel appointments and delete" : "Delete patient"}
            </Button>
          )}
          <Button onClick={onClose}>{partnersOwn ? "OK" : "Keep patient"}</Button>
        </div>
      </div>
    </Dialog>
  );
}
