"use client";
/**
 * One of MY patients: name and phone (from this device), the code, their appointments
 * (upcoming first, then past; tap one for its details, cancel an upcoming one), and deleting
 * the patient (with their upcoming appointments, after asking).
 * Send Booking Link (M2-F): a link the patient opens to pick a time; their links listed below it.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { ChevronRightIcon, PencilIcon, PhoneIcon, ShareIcon, TrashIcon, TwinsIcon } from "@/components/ui/icons";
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
import { FitLine } from "@/components/ui/fit-line";
import { useT } from "@/lib/i18n/client";

export function PatientDetails({
  patient,
  now,
  settings,
  userId,
  partners,
}: {
  /** My partners ("With" on Send Booking Link). */
  partners: Person[];
  patient: PatientPage;
  /** The time the page was made (server time), to split upcoming from past. */
  now: string;
  settings: CalendarSettings;
  userId: string;
}) {
  const { guard } = useNeedsInternet();
  const t = useT();
  const P = t.patients;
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
    <div className="sd-page-grey sd-column mx-auto flex w-full max-w-2xl flex-col gap-7">
      {/* Like a contact on the iPhone: name and code, then a row of round buttons.
          The round back button is in the frame's top row (components/nav/top-row.tsx). */}
      <section className="flex flex-col items-center gap-5">
        <div className="flex max-w-full flex-col items-center gap-1 text-center">
          {loading ? (
            <h1 className="text-title">&nbsp;</h1>
          ) : saved?.name ? (
            <FitLine className="max-w-full text-title text-ink">{saved.name}</FitLine>
          ) : (
            <h1 className="text-title text-ink-3">{P.noNameYet}</h1>
          )}
          {/* The code is for the app (matching across devices), not for the user: small and faded. */}
          <span className="font-mono text-footnote text-ink-2" dir="ltr">{patient.code}</span>
        </div>
        <div className="flex w-full max-w-sm items-start justify-between">
          {saved?.phone ? (
            <a href={`tel:${saved.phone}`} aria-label={P.page.callWho(saved.name || patient.code)} className={actionClass}>
              <ActionFace word={P.page.call}><PhoneIcon size={20} /></ActionFace>
            </a>
          ) : (
            <button type="button" disabled className={actionClass}>
              <ActionFace word={P.page.call}><PhoneIcon size={20} /></ActionFace>
            </button>
          )}
          <button
            type="button"
            aria-label={P.page.sendLink}
            title={P.page.sendLink}
            onClick={() => setSendingLink(true)}
            className={actionClass}
            {...guard(P.page.sendLink, loading)}
          >
            <ActionFace word={P.page.linkWord}><ShareIcon /></ActionFace>
          </button>
          <button
            type="button"
            aria-label={P.page.editNamePhone}
            title={P.page.editNamePhone}
            onClick={() => setEditing(true)}
            className={actionClass}
            // Works offline too (O2): the name is saved on this device; with sync on it's sent later.
            disabled={!local.ready}
          >
            <ActionFace word={P.page.edit}><PencilIcon /></ActionFace>
          </button>
          <button
            type="button"
            onClick={() => setFindingSimilar(true)}
            className={actionClass}
            {...guard(P.page.findSimilar, !local.ready || !myIdList)}
          >
            <ActionFace word={P.page.findSimilar}><TwinsIcon /></ActionFace>
          </button>
          <button
            type="button"
            aria-label={P.page.deletePatient}
            title={P.page.deletePatient}
            onClick={() => setDeleting(true)}
            className={actionClass}
            {...guard(P.page.deletePatient)}
          >
            <ActionFace word={P.page.delete} danger><TrashIcon /></ActionFace>
          </button>
        </div>
      </section>
      {message && <p role="status" className="-my-2 text-center text-subhead text-ink-2">{message}</p>}

      <Card>
        <dl className="flex flex-col gap-0.5 px-4 py-3">
          <dt className="text-footnote text-ink-2">{P.phone}</dt>
          <dd className="text-body">
            {saved?.phone ? (
              <a href={`tel:${saved.phone}`} className="text-accent tabular-nums" dir="ltr">{saved.phone}</a>
            ) : (
              <span className="text-ink-3">–</span>
            )}
          </dd>
        </dl>
      </Card>

      <LinkList
        userId={userId}
        patientId={patient.id}
        reload={linksVersion}
        now={now}
        settings={settings}
        onCancelled={() => {
          setMessage(P.page.linkCancelled);
          router.refresh(); // a waiting request on it is gone
        }}
      />

      <VisitList
        title={P.page.upcoming}
        visits={upcoming}
        now={now}
        settings={settings}
        empty={P.page.noUpcoming}
        onOpen={(v) => setVisit({ v, upcoming: true })}
      />
      <VisitList
        title={P.page.past}
        visits={past}
        now={now}
        settings={settings}
        empty={P.page.noPast}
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
            setMessage(P.mergedInto(kept.code));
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
            setMessage(P.page.appointmentCancelled);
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
  const t = useT();
  return (
    <section>
      <SectionHeader
        title={
          <>
            {title}
            {visits.length > 0 && <span className="ms-2 inline-block text-subhead font-normal text-ink-2">{visits.length}</span>}
          </>
        }
      />
      <Card>
        {visits.length === 0 ? (
          <p className="px-4 py-3.5 text-body text-ink-2">{empty}</p>
        ) : (
          <ul className="flex flex-col">
            {visits.map((v) => (
              <li key={v.id} className="relative after:absolute after:start-4 after:end-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden">
                <button type="button" onClick={() => onOpen(v)} className="flex w-full items-center gap-3 px-4 py-3 text-start active:bg-fill">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-headline text-ink">{v.title ?? t.patients.noProcedure}</span>
                    <span className="text-subhead text-ink-2">
                      {formatVisit(v.start, v.end, now, settings.timeZone, settings.formatLocale)}
                      {v.partner && ` · ${v.partner.role === "assistant" ? t.patients.page.partnerAssisting(v.partner.name) : t.patients.page.partnerMain(v.partner.name)}`}
                    </span>
                  </span>
                  <span aria-hidden className="sd-flip-rtl text-ink-3">
                    <ChevronRightIcon size={16} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

/** One of the round buttons under the name: a circle with an icon and a small word under it. */
const actionClass = "sd-press flex w-16 flex-col items-center gap-1.5 disabled:opacity-40";

function ActionFace({ word, danger = false, children }: { word: string; danger?: boolean; children: ReactNode }) {
  return (
    <>
      <span className={`flex h-12 w-12 items-center justify-center rounded-full bg-surface ${danger ? "text-danger" : "text-accent"}`}>
        {children}
      </span>
      <span className={`text-caption whitespace-nowrap ${danger ? "text-danger" : "text-accent"}`}>{word}</span>
    </>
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
  const t = useT();
  const V = t.patients.visit;
  const role = (r: "main" | "assistant") => (r === "main" ? V.main : V.assisting);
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
    <Dialog title={v.title ?? t.patients.noProcedure} onClose={onClose}>
      <div className="flex flex-col gap-4 text-subhead text-ink">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-ink-2">{V.when}</dt>
          <dd>
            {formatVisit(v.start, v.end, now, settings.timeZone, settings.formatLocale)} (
            {formatDuration(minutesBetween(v.start, v.end), t.calendar.duration)})
          </dd>
          <dt className="text-ink-2">{V.patient}</dt>
          <dd>
            {patientName && <>{patientName} · </>}
            <span className="font-mono" dir="ltr">{patientCode}</span>
          </dd>
          <dt className="text-ink-2">{V.you}</dt>
          <dd>{role(v.myRole)}</dd>
          <dt className="text-ink-2">{V.partner}</dt>
          <dd>{v.partner ? V.partnerRole(v.partner.name, role(v.partner.role)) : V.noPartner}</dd>
          <dt className="text-ink-2">{V.booked}</dt>
          <dd>
            {v.bookedBy === "me"
              ? V.bookedByMe(formatDay(v.bookedAt, now, settings.timeZone, settings.formatLocale))
              : V.bookedBy(formatDay(v.bookedAt, now, settings.timeZone, settings.formatLocale), v.bookedBy)}
          </dd>
        </dl>
        {upcoming && (
          <Link
            href={calendarFocusRoute(v.id, v.start, patientCode)}
            className={buttonClass("filled")}
          >
            {V.showInCalendar}
          </Link>
        )}
        {upcoming && v.mine && (
          <>
            <FormError message={error} />
            {confirmCancel ? (
              <div className="flex gap-2">
                <Button variant="destructive" className="flex-1" onClick={cancel} {...guard(V.confirmCancel, busy)}>{V.confirmCancel}</Button>
                <Button variant="tinted" className="flex-1" onClick={() => setConfirmCancel(false)}>{V.keep}</Button>
              </div>
            ) : (
              <Button variant="destructive" onClick={() => setConfirmCancel(true)} {...guard(V.cancel)}>{V.cancel}</Button>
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
  const t = useT();
  const D = t.patients.delete;
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const who = name ? `${name} (${patient.code})` : patient.code;
  const partnersOwn = upcoming.some((v) => !v.mine);
  const partner = upcoming.find((v) => v.partner)?.partner?.name;

  return (
    <Dialog title={D.title} onClose={onClose}>
      <div className="flex flex-col gap-4 text-subhead text-ink">
        {partnersOwn ? (
          <p>{D.partnerOwns(who)}</p>
        ) : (
          <>
            {upcoming.length > 0 && (
              <>
                <p>{D.upcomingCount(upcoming.length)}</p>
                <ul className="flex list-disc flex-col gap-0.5 ps-5">
                  {upcoming.map((v) => (
                    <li key={v.id}>
                      {v.title ?? t.patients.noProcedure}, {formatVisit(v.start, v.end, now, settings.timeZone, settings.formatLocale)}
                    </li>
                  ))}
                </ul>
                <p>{D.willCancel(upcoming.length, partner)}</p>
              </>
            )}
            <p>
              {D.deletes(who)}
              {settings.backupFileOn && D.backupFirst}
            </p>
          </>
        )}
        <FormError message={error} />
        <div className="flex flex-wrap gap-2">
          {!partnersOwn && (
            <Button
              variant="destructive"
              {...guard(upcoming.length > 0 ? D.cancelAndDelete : t.patients.page.deletePatient, busy)}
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
              {upcoming.length > 0 ? D.cancelAndDelete : t.patients.page.deletePatient}
            </Button>
          )}
          <Button variant="tinted" onClick={onClose}>{partnersOwn ? t.common.ok : D.keep}</Button>
        </div>
      </div>
    </Dialog>
  );
}
