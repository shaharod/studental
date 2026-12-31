"use client";
/**
 * One appointment (redesign 2: also opened from a patient's page). Opens as a SUMMARY: my role, the
 * procedure and when; the patient (call, › to their page); who's with me and my course; then Add to
 * Calendar and Cancel.
 *  - The patient line shows the name (and phone) only to the patient's owner, from this device;
 *    the partner sees the code.
 *  - Only the owner (the main, whose patient it is) gets the pencil (Edit: change the procedure,
 *    the time and the patient's details; those stay on this device) and Cancel (asks first).
 *    The database enforces this too.
 *  - A waiting booking request (M2-F) shows "Waiting for your approval" with Approve | Decline
 *    for the owner (the partner only sees that it waits); no Edit until it is approved.
 *    Offline (O2) the answer waits on this device and is sent later (the reply uses `request`).
 *  - Message (the owner, coming appointments): the text for the patient, with the link to the
 *    appointment's page (booking/appointment-message.tsx).
 *  - "Add to Calendar" (main and assistant, scheduled appointments, installed app only) puts a one-time copy in
 *    the user's own calendar app: procedure + patient code, never a name. Works offline. A phone
 *    browser shows "Install the app…" instead (opens the install steps); a computer browser nothing.
 */
import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, IconButton, iconButtonClass, ROW_PRESS } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldGroup, FieldRow } from "@/components/ui/field-row";
import { Window } from "@/components/ui/window";
import { patientRoute } from "@/lib/app-routes";
import { appointmentLabel } from "@/lib/calendar/events";
import { formatRange, fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import { patientNameIn } from "@/lib/calendar/title";
import type { Appointment, CalendarSettings, Person } from "@/lib/calendar/types";
import { cancelAppointment, moveAppointment, renameAppointment } from "@/server/calendar/actions";
import { AppointmentCourse } from "@/components/courses/course-field";
import { AppointmentMessage } from "@/components/booking/appointment-message";
import { RequestActions } from "@/components/booking/request-actions";
import type { BookingRequest } from "@/lib/booking/types";
import { Avatar, PatientDetails } from "./patient-picker";
import { TitleRow } from "./title-field";
import { TimeRows, WindowError } from "./window-parts";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { Icon } from "@/components/ui/icons";
import { addToCalendar } from "@/lib/calendar/add-to-calendar";
import { InstallGuide } from "@/components/pwa/install-guide";
import { NamesInApp } from "@/components/devices/names-in-app";
import { useIsMobile, useIsStandalone } from "@/components/pwa/install-state";

export function AppointmentDialog({
  settings,
  appointment: a,
  me,
  partner,
  others,
  local,
  back,
  onClose,
  onDone,
  onDecided,
  requests,
  onPatientPage,
}: {
  settings: CalendarSettings;
  appointment: Appointment;
  me: Person;
  partner: Person | null;
  /** A former partner, on our past appointments. */
  others?: Person[];
  local: LocalPatients;
  /** Opened from a patient's or a course's page: a link back there. */
  back?: { href: string; label: string };
  onClose: () => void;
  onDone: (message: string) => void;
  /** A booking request was approved or declined here (the calendar reloads unless `queued`; the box stays open for the reply). */
  onDecided?: (choice: "approve" | "decline", queued: boolean) => void;
  /** The requests waiting for me, as loaded with the page: an answer given offline builds the reply from them. */
  requests?: BookingRequest[];
  /** r2:screens-b. Opened on the patient's own page: no link to that page; `calendarHref` (a coming visit) =
   *  Show in Calendar; a past visit (no `calendarHref`) is only to look at: no Edit, no Cancel. */
  onPatientPage?: { calendarHref?: string };
}) {
  const t = useT();
  const T = t.calendar;
  const { offline, guard } = useNeedsInternet();
  const tz = settings.timeZone;
  const { title } = appointmentLabel(a, partner ? [me, partner] : [me], undefined, t);
  const isOwner = a.ownerUserId === me.id;
  const mayChange = isOwner && (!onPatientPage || !!onPatientPage.calendarHref);
  const saved = a.patientId ? local.byId.get(a.patientId) : undefined;
  const [editing, setEditing] = useState(false);
  const waiting = a.status === "requested";
  /** Approved or declined here: the reply for the patient is showing. */
  const [decided, setDecided] = useState(false);
  /** Add to Calendar only in the installed app (user, 2026-12-30); a phone browser gets an install line. */
  const installed = useIsStandalone();
  const phone = useIsMobile();
  const [installOpen, setInstallOpen] = useState(false);

  /** Message for the Patient is open (the owner's coming appointments). */
  const [messaging, setMessaging] = useState(false);
  /** When this window opened: an appointment that is over has no message. */
  const [openedAt] = useState(() => Date.now());
  const mayMessage = mayChange && a.kind === "patient" && Date.parse(a.end) > openedAt;

  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const personName = (id: string) => {
    const p = id === partner?.id ? partner : others?.find((o) => o.id === id);
    return p ? p.fullName || p.name : "—";
  };
  const ownerName = a.ownerUserId === partner?.id ? partner.name : T.theMain;
  const mine = a.participants.find((p) => p.userId === me.id);
  const withMe = a.participants.filter((p) => p.userId !== me.id);
  const settled = !waiting && !decided;
  /** The name only for the patient's owner, from this device. */
  const name = isOwner ? (saved?.name ?? "") : "";

  async function cancel() {
    setBusy(true);
    setError(undefined);
    const r = await cancelAppointment(a.id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone(T.appointmentCancelled);
  }

  if (messaging) {
    return (
      <AppointmentMessage appointmentId={a.id} start={a.start} name={saved?.name} phone={saved?.phone} settings={settings} onClose={() => setMessaging(false)} />
    );
  }
  if (editing) return <EditWindow settings={settings} appointment={a} local={local} onBack={() => setEditing(false)} onDone={onDone} />;

  const tile = "sd-press flex h-16 flex-1 flex-col items-center justify-center gap-1.5 rounded-[14px] bg-surface text-caption font-medium disabled:opacity-50";
  const patient = (
    <>
      <Avatar name={name} large />
      <span className="sd-press-text sd-press-start flex min-w-0 flex-1 flex-col">
        {name && <span className="truncate text-headline text-ink">{name}</span>}
        <span dir="ltr" className={`font-mono rtl:text-end ${name ? "text-footnote text-ink-2" : "text-body text-ink"}`}>{a.patientCode}</span>
      </span>
    </>
  );
  return (
    <Window
      title={settled ? title : T.bookingRequestTitle(title)}
      titleHidden
      onClose={onClose}
      icons={
        mayChange &&
        settled && (
          <IconButton label={t.common.edit} tone="soft" onClick={() => setEditing(true)} {...guard(t.common.edit)}>
            <Icon name="pencil" size={18} />
          </IconButton>
        )
      }
    >
      {back && (
        <Link href={back.href} className="-my-2 flex items-center gap-1 px-1 text-subhead text-link">
          <span className="flex"><Icon name="back" size={16} weight={2.2} /></span> {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-1 px-1">
        {mine && (
          <span className="flex items-center gap-1.5 text-footnote font-semibold text-link">
            <Icon name={mine.role === "main" ? "main" : "assistant"} size={16} />
            {mine.role === "main" ? T.roleMain : T.roleAssistant}
          </span>
        )}
        <span className="text-[1.625rem] leading-[1.15] font-bold tracking-[-0.02em] break-words text-ink">{title}</span>
        <span className="text-subhead text-ink-2">{formatRange(a.start, a.end, tz, settings.formatLocale)}</span>
      </div>
      <WindowError message={error} />

      {(waiting || decided) && (
        <section className="flex flex-col gap-3 rounded-xl border border-dashed border-ink-3 bg-surface p-3.5">
          {!decided && <p className="text-body font-medium">{isOwner ? T.waitsForYou : T.waitingFor(ownerName)}</p>}
          {isOwner && (
            <RequestActions
              appointmentId={a.id}
              title={a.title ?? title}
              start={a.start}
              request={requests?.find((r) => r.appointmentId === a.id)}
              name={saved?.name}
              phone={saved?.phone}
              settings={settings}
              onDecided={(choice, queued) => {
                setDecided(true);
                onDecided?.(choice, queued);
              }}
              onClose={onClose}
            />
          )}
        </section>
      )}

      {a.kind === "patient" && (
        <FieldGroup note={!isOwner ? T.partnerOwns(ownerName) : local.namesOff ? undefined : local.codesOnly ? <NamesInApp /> : settled && !saved?.name ? T.noNameHere : undefined}>
          <div role="group" aria-label={T.patient} className="flex min-h-16 items-center gap-3 px-3.5">
            {isOwner && a.patientCode && !onPatientPage ? (
              // To the patient's page.
              <Link href={patientRoute(a.patientCode)} className={`${ROW_PRESS} order-1 -mx-2 flex min-h-13 min-w-0 flex-1 items-center gap-3 px-2`}>
                {patient}
              </Link>
            ) : (
              patient
            )}
            {isOwner && saved?.phone && (
              <a href={`tel:${saved.phone}`} aria-label={t.calendar.call} title={t.calendar.call} className={`${iconButtonClass("tinted")} order-2`}>
                <Icon name="phone" size={18} />
              </a>
            )}
            {isOwner && a.patientCode && !onPatientPage && (
              <span aria-hidden className="order-3 flex text-ink-3"><Icon name="forward" size={16} weight={2.2} /></span>
            )}
          </div>
        </FieldGroup>
      )}

      <FieldGroup>
        {withMe.length === 0 && (
          <FieldRow icon="people" label={T.with}><span className="text-body text-ink-2">{T.noPartner}</span></FieldRow>
        )}
        {withMe.map((p) => (
          <FieldRow key={p.userId} icon="people" label={T.with}>
            <span className="min-w-0 flex-1 truncate text-body text-ink">
              {personName(p.userId)} <span className="text-ink-2">· {p.role === "main" ? T.isMain : T.isAssisting}</span>
            </span>
          </FieldRow>
        ))}
        {a.kind === "patient" && !decided && <AppointmentCourse appointmentId={a.id} />}
      </FieldGroup>

      {settled && (installed || mayChange) && !confirmCancel && (
        <div className="flex gap-2">
          {onPatientPage?.calendarHref && (
            <Link href={onPatientPage.calendarHref} className={`${tile} px-1 text-center text-link`}>
              <Icon name="calendar" size={20} />
              <span className="sd-press-text">{t.patients.visit.showInCalendar}</span>
            </Link>
          )}
          {installed && (
            <button
              type="button"
              className={`${tile} text-link`}
              onClick={() =>
                addToCalendar(
                  {
                    appointmentId: a.id,
                    procedure: a.title ?? title,
                    patientCode: a.patientCode,
                    start: a.start,
                    end: a.end,
                  },
                  { ...settings.addToCalendar, timeZone: settings.timeZone },
                  T,
                )
              }
            >
              <Icon name="calendarPlus" size={20} />
              <span className="sd-press-text">{T.addToCalendar}</span>
            </button>
          )}
          {mayMessage && (
            <button type="button" className={`${tile} text-link`} onClick={() => setMessaging(true)} {...guard(t.booking.messageTitle)} aria-label={offline ? t.offline.needsInternetFor(t.booking.messageTitle) : t.booking.messageTitle}>
              <Icon name="copy" size={20} />
              <span className="sd-press-text">{t.booking.message}</span>
            </button>
          )}
          {mayChange && (
            <button type="button" className={`${tile} text-danger [--sd-press-bg:var(--sd-danger)]`} onClick={() => setConfirmCancel(true)} {...guard(T.cancelAppointment)} aria-label={offline ? t.offline.needsInternetFor(T.cancelAppointment) : T.cancelAppointment}>
              <Icon name="calendarX" size={20} />
              <span className="sd-press-text">{t.common.cancel}</span>
            </button>
          )}
        </div>
      )}
      {confirmCancel && (
        <div className="flex gap-2">
          <Button className="flex-1 bg-danger-tint! text-danger! [--sd-press-bg:var(--sd-danger)]" onClick={cancel} {...guard(T.yesCancel, busy)}>{T.yesCancel}</Button>
          <Button className="flex-1" onClick={() => setConfirmCancel(false)}>{T.keepIt}</Button>
        </div>
      )}
      {settled && !installed && phone && (
        <button type="button" onClick={() => setInstallOpen(true)} className="px-1 text-start text-subhead text-link">
          {T.installToAddToCalendar}
        </button>
      )}
      {installOpen && (
        <Dialog title={t.pwa.installTitle(settings.appName)} onClose={() => setInstallOpen(false)}>
          <InstallGuide appName={settings.appName} backupFileOn={settings.backupFileOn} onInstalled={() => setInstallOpen(false)} />
        </Dialog>
      )}
    </Window>
  );
}

/** The owner's Edit: procedure, time, the patient's details (on this device). ✓ saves, × goes back to the summary. */
function EditWindow({
  settings,
  appointment: a,
  local,
  onBack,
  onDone,
}: {
  settings: CalendarSettings;
  appointment: Appointment;
  local: LocalPatients;
  onBack: () => void;
  onDone: (message: string) => void;
}) {
  const t = useT();
  const T = t.calendar;
  const { offline } = useNeedsInternet();
  const tz = settings.timeZone;
  const saved = a.patientId ? local.byId.get(a.patientId) : undefined;
  const s = toLocalParts(a.start, tz);
  const startTimes = { date: s.date, from: s.time, to: toLocalParts(a.end, tz).time };
  const [times, setTimes] = useState(startTimes);
  const [newTitle, setNewTitle] = useState(a.title ?? "");
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  /** Saves whatever changed: procedure and time on the server, the patient's details on this device. */
  async function save() {
    const from = fromLocalParts(times.date, times.from, tz);
    const to = fromLocalParts(times.date, times.to, tz);
    if (!from || !to) return setError(T.checkDateTimes);
    const titleChanged = newTitle.trim() !== (a.title ?? "");
    const timeChanged = JSON.stringify(times) !== JSON.stringify(startTimes);
    const detailsChanged = name.trim() !== (saved?.name ?? "") || phone.trim() !== (saved?.phone ?? "");
    if (titleChanged) {
      if (!newTitle.trim()) return setError(t.common.requiredMissing);
      if (patientNameIn(newTitle, [...local.names.values(), name], settings.nameCheckMinLetters)) {
        return setError(T.nameInTitle);
      }
    }
    if (!titleChanged && !timeChanged && !detailsChanged) return onBack();

    setBusy(true);
    setError(undefined);
    const steps = [
      titleChanged ? () => renameAppointment(a.id, newTitle.trim()) : null,
      timeChanged ? () => moveAppointment(a.id, from, to) : null,
    ];
    for (const step of steps) {
      if (!step) continue;
      const r = await step();
      if (!r.ok) {
        setBusy(false);
        return setError(r.error);
      }
    }
    if (detailsChanged && a.patientId && a.patientCode) {
      await local.save({ patientId: a.patientId, code: a.patientCode, name, phone });
    }
    setBusy(false);
    onDone(T.changesSaved);
  }

  return (
    <Window
      title={T.editAppointment}
      onClose={onBack}
      done={{ label: offline ? t.offline.needsInternetFor(T.saveChanges) : T.saveChanges, disabled: offline || busy, onClick: save }}
    >
      <WindowError message={error} />
      <TimeRows date={times.date} from={times.from} to={times.to} onChange={setTimes} />
      <TitleRow value={newTitle} maxLength={settings.titleMaxLength} onChange={setNewTitle} />
      {a.kind === "patient" && a.patientId && !local.codesOnly && (
        <PatientDetails name={name} phone={phone} onName={setName} onPhone={setPhone} note={T.localOnly} />
      )}
      <NamesInApp className="px-3.5" />
    </Window>
  );
}
