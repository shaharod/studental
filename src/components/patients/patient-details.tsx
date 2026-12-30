"use client";
/**
 * One of MY patients: name and phone (from this device), the code, their appointments
 * (upcoming first, then past; tap one for its details, cancel an upcoming one), and deleting
 * the patient (with their upcoming appointments, after asking).
 * Send Booking Link (M2-F): a link the patient opens to pick a time; their links listed below it.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { buttonClass, ROW_PRESS, TILE_BUTTON } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { ChevronRightIcon, Icon, type IconName } from "@/components/ui/icons";
import { MenuButton, MenuItem } from "@/components/ui/menu";
import { OpenCard } from "@/components/transitions";
import { APP_ROUTES, calendarFocusRoute, patientRoute } from "@/lib/app-routes";
import { formatDay, formatDuration, formatVisit, minutesBetween, toLocalParts } from "@/lib/calendar/time";
import type { CalendarSettings, Person } from "@/lib/calendar/types";
import { formatAs, formatTime, formatTimeRange } from "@/lib/i18n/format";
import { cancelAppointment } from "@/server/calendar/actions";
import { deleteMyPatient, type PatientPage, type PatientVisit } from "@/server/patients/patient-actions";
import { LinkList } from "@/components/booking/link-list";
import { SendLinkDialog } from "@/components/booking/send-link-dialog";
import { FindSimilarDialog } from "./duplicates";
import { EditPatientDialog } from "./edit-patient-dialog";
import { useMyPatients } from "./my-patients";
import { InitialsCircle, patientCardId } from "./patient-card";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { FitLine } from "@/components/ui/fit-line";
import { useT } from "@/lib/i18n/client";

export function PatientDetails({
  patient,
  now,
  partners,
}: {
  /** My partners ("With" on Send Booking Link). */
  partners: Person[];
  patient: PatientPage;
  /** The time the page was made (server time), to split upcoming from past. */
  now: string;
}) {
  const { settings, userId, local, codes, myIds, reload } = useMyPatients();
  const { guard } = useNeedsInternet();
  const t = useT();
  const P = t.patients;
  const router = useRouter();
  const saved = local.byId.get(patient.id);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [findingSimilar, setFindingSimilar] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  /** Bumped to load the booking links again. */
  const [linksVersion, setLinksVersion] = useState(0);
  const [message, setMessage] = useState<string>();
  /** The appointment whose details are open, and whether it's still upcoming. */
  const [visit, setVisit] = useState<{ v: PatientVisit; upcoming: boolean } | null>(null);

  const nowMs = Date.parse(now);
  const upcoming = patient.visits.filter((v) => Date.parse(v.end) > nowMs);
  const past = patient.visits.filter((v) => Date.parse(v.end) <= nowMs).reverse(); // newest first
  const loading = !(local.ready || local.unavailable);

  return (
    <div className="sd-column mx-auto flex w-full max-w-2xl flex-col gap-3 lg:mx-0 lg:gap-4">
      {/* The initials, the name and the code: a card of the list grows into this. */}
      <OpenCard id={patientCardId(patient.code)}>
        <section className="flex max-w-full flex-col items-center gap-1 text-center lg:flex-row lg:gap-4 lg:text-start">
          <InitialsCircle name={saved?.name} size="page" />
          <div className="flex max-w-full min-w-0 flex-col items-center gap-1 lg:items-start">
            {loading ? (
              <h1 className="mt-1.5 text-title lg:mt-0">&nbsp;</h1>
            ) : saved?.name ? (
              <FitLine className="mt-1.5 max-w-full text-title text-ink lg:mt-0">{saved.name}</FitLine>
            ) : (
              <h1 className="mt-1.5 text-title text-ink-2 lg:mt-0">{P.noNameYet}</h1>
            )}
            {/* The code is for the app (matching across devices), not for the user: small and faded. */}
            <span className="font-mono text-footnote text-ink-2" dir="ltr">{patient.code}</span>
          </div>
        </section>
      </OpenCard>
      <div className="flex gap-2 lg:gap-2.5">
        {saved?.phone ? (
          <a href={`tel:${saved.phone}`} aria-label={P.page.callWho(saved.name || patient.code)} title={P.page.call} className={tileClass}>
            <TileFace icon="phone" word={P.page.call} />
          </a>
        ) : (
          <button type="button" disabled className={tileClass}>
            <TileFace icon="phone" word={P.page.call} />
          </button>
        )}
        <button
          type="button"
          aria-label={P.page.sendLink}
          title={P.page.sendLink}
          aria-expanded={sendingLink}
          onClick={() => setSendingLink(true)}
          className={tileClass}
          {...guard(P.page.sendLink, loading)}
        >
          <TileFace icon="link" word={P.page.linkWord} />
        </button>
        <button
          type="button"
          aria-label={P.page.editNamePhone}
          title={P.page.editNamePhone}
          aria-expanded={editing}
          onClick={() => setEditing(true)}
          className={tileClass}
          // Works offline too (O2): the name is saved on this device; with sync on it's sent later.
          disabled={!local.ready}
        >
          <TileFace icon="pencil" word={P.page.edit} />
        </button>
        <MenuButton label={P.page.more} icon="more" tile width="w-60">
          {(close) => (
            <>
              <MenuItem
                icon="findSimilar"
                iconAtEnd
                label={P.page.findSimilar}
                {...guard(P.page.findSimilar, !local.ready || codes === null)}
                onClick={() => {
                  close();
                  setFindingSimilar(true);
                }}
              />
              <MenuItem
                icon="trash"
                iconAtEnd
                danger
                label={P.page.deletePatient}
                {...guard(P.page.deletePatient)}
                onClick={() => {
                  close();
                  setDeleting(true);
                }}
              />
            </>
          )}
        </MenuButton>
      </div>
      {message && <p role="status" className="text-center text-subhead text-ink-2">{message}</p>}

      <Card>
        <dl className="flex flex-col gap-px px-3.5 py-2.5">
          <dt className="text-footnote text-ink-2">{P.phone}</dt>
          <dd className="text-headline font-normal">
            {saved?.phone ? (
              <a href={`tel:${saved.phone}`} className="text-link tabular-nums"><bdi dir="ltr">{saved.phone}</bdi></a>
            ) : (
              <span className="text-ink-2">–</span>
            )}
          </dd>
        </dl>
      </Card>

      <VisitList
        title={P.page.upcoming}
        visits={upcoming}
        settings={settings}
        now={now}
        empty={P.page.noUpcoming}
        onOpen={(v) => setVisit({ v, upcoming: true })}
      />
      <LinkList
        userId={userId}
        patientId={patient.id}
        reload={linksVersion}
        now={now}
        settings={settings}
        onCancelled={() => {
          setMessage(P.page.linkCancelled);
          router.refresh(); // a waiting request on it is gone
          reload();
        }}
      />
      <VisitList
        title={P.page.past}
        visits={past}
        past
        settings={settings}
        now={now}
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
            reload();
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
            reload();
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
          onDeleted={async () => {
            await local.remove(patient.id);
            reload();
          }}
          onClose={() => setDeleting(false)}
        />
      )}
    </div>
  );
}

/** The day in a small square: month above, number below. */
export function DateTile({ iso, past = false, settings }: { iso: string; past?: boolean; settings: CalendarSettings }) {
  const o = { formatLocale: settings.formatLocale, timeZone: settings.timeZone };
  return (
    <span className={`flex h-11.5 w-11 shrink-0 flex-col items-center justify-center rounded-field leading-none ${past ? "bg-fill text-ink-2" : "bg-accent-tint text-link"}`}>
      <span className="text-[0.6875rem] font-semibold uppercase">{formatAs("month", iso, o)}</span>
      <span className="mt-0.5 text-[1.1875rem] font-bold">{Number(toLocalParts(iso, settings.timeZone).date.slice(-2))}</span>
    </span>
  );
}

function VisitList({
  title,
  visits,
  past = false,
  settings,
  now,
  empty,
  onOpen,
}: {
  title: string;
  visits: PatientVisit[];
  past?: boolean;
  settings: CalendarSettings;
  now: string;
  empty: string;
  onOpen: (v: PatientVisit) => void;
}) {
  const t = useT();
  const o = { formatLocale: settings.formatLocale, timeZone: settings.timeZone };
  const yearOf = (iso: string) => toLocalParts(iso, settings.timeZone).date.slice(0, 4);
  const line = (v: PatientVisit) =>
    [
      formatAs("weekday", v.start, o),
      // The square has no year: a past visit of another year says it here.
      past && yearOf(v.start) !== yearOf(now) && yearOf(v.start),
      formatTimeRange(formatTime(v.start, o), formatTime(v.end, o), o.formatLocale),
      v.partner && (v.partner.role === "assistant" ? t.patients.page.partnerAssisting(v.partner.name) : t.patients.page.partnerMain(v.partner.name)),
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <section className="mt-1.5">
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
          <p className="px-3.5 py-3.5 text-body text-ink-2">{empty}</p>
        ) : (
          <ul className="flex flex-col divide-y-[0.5px] divide-separator">
            {visits.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => onOpen(v)} className={`${ROW_PRESS} flex w-full items-center gap-3 px-3.5 py-3 text-start`}>
                  <DateTile iso={v.start} past={past} settings={settings} />
                  <span className="sd-press-text sd-press-start flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={`text-body font-semibold ${past ? "text-ink-2" : "text-ink"}`}>{v.title ?? t.patients.noProcedure}</span>
                    <span className="text-footnote text-ink-2">{line(v)}</span>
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

/** One of the four white tiles under the name: an icon with its word under it. */
const tileClass = `${TILE_BUTTON} flex-1`;

function TileFace({ icon, word }: { icon: IconName; word: string }) {
  return (
    <>
      <Icon name={icon} size={20} />
      <span className="sd-press-text max-w-full truncate px-1">{word}</span>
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
