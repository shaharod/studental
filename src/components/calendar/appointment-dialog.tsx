"use client";
/**
 * One appointment. Opens as a SUMMARY: the procedure, when, the patient, who's in it.
 *  - The patient line shows the name (and phone) only to the patient's owner, from this device;
 *    the partner sees the code.
 *  - Only the owner (the main, whose patient it is) gets an "Edit" button: change the procedure,
 *    the time and the patient's details (those stay on this device), or cancel the appointment.
 *    The database enforces this too.
 *  - A waiting booking request (M2-F) shows "Waiting for your approval" with Approve | Decline
 *    for the owner (the partner only sees that it waits); no Edit until it is approved.
 *    Offline (O2) the answer waits on this device and is sent later (the reply uses `request`).
 *  - "Add to Calendar" (main and assistant, scheduled appointments, installed app only) puts a one-time copy in
 *    the user's own calendar app: procedure + patient code, never a name. Works offline. A phone
 *    browser shows "Install the app…" instead (opens the install steps); a computer browser nothing.
 */
import { useT } from "@/lib/i18n/client";
import Link from "next/link";
import { useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, Dialog, TimeFields } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { appointmentLabel } from "@/lib/calendar/events";
import { formatRange, fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import { patientNameIn } from "@/lib/calendar/title";
import type { Appointment, CalendarSettings, Person } from "@/lib/calendar/types";
import { cancelAppointment, moveAppointment, renameAppointment } from "@/server/calendar/actions";
import { AppointmentCourse } from "@/components/courses/course-field";
import { RequestActions } from "@/components/booking/request-actions";
import type { BookingRequest } from "@/lib/booking/types";
import { TitleField } from "./title-field";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { CalendarPlusIcon } from "@/components/ui/icons";
import { addToCalendar } from "@/lib/calendar/add-to-calendar";
import { InstallGuide } from "@/components/pwa/install-guide";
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
}) {
  const t = useT();
  const T = t.calendar;
  const { guard } = useNeedsInternet();
  const tz = settings.timeZone;
  const { title } = appointmentLabel(a, partner ? [me, partner] : [me], undefined, t);
  const isOwner = a.ownerUserId === me.id;
  const saved = a.patientId ? local.byId.get(a.patientId) : undefined;
  const [editing, setEditing] = useState(false);
  const waiting = a.status === "requested";
  /** Approved or declined here: the reply for the patient is showing. */
  const [decided, setDecided] = useState(false);
  /** Add to Calendar only in the installed app (user, 2026-12-30); a phone browser gets an install line. */
  const installed = useIsStandalone();
  const phone = useIsMobile();
  const [installOpen, setInstallOpen] = useState(false);

  const personName = (id: string) =>
    id === me.id ? T.me(me.name) : id === partner?.id ? partner.name : (others?.find((o) => o.id === id)?.name ?? "—");
  const ownerName = a.ownerUserId === partner?.id ? partner.name : T.theMain;

  return (
    <Dialog title={waiting || decided ? T.bookingRequestTitle(title) : title} onClose={onClose}>
      {back && !editing && (
        <Link
          href={back.href}
          className="-mt-1 mb-3 flex items-center gap-1 text-subhead text-accent"
        >
          <span aria-hidden className="sd-flip-rtl inline-block text-lg leading-none">‹</span> {back.label}
        </Link>
      )}
      {editing ? (
        <EditForm
          settings={settings}
          appointment={a}
          local={local}
          onBack={() => setEditing(false)}
          onDone={onDone}
        />
      ) : (
        <div className="flex flex-col gap-4 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
            <dt className="text-ink-2">{T.when}</dt>
            <dd>{formatRange(a.start, a.end, tz, settings.formatLocale)}</dd>
            {a.kind === "patient" && (
              <>
                <dt className="text-ink-2">{T.patient}</dt>
                <dd>
                  {isOwner && saved?.name ? (
                    saved.name
                  ) : (
                    <span className="font-mono" dir="ltr">{a.patientCode}</span>
                  )}
                </dd>
              </>
            )}
            {isOwner && saved?.phone && (
              <>
                <dt className="text-ink-2">{T.phone}</dt>
                <dd>
                  <a href={`tel:${saved.phone}`} className="text-accent" dir="ltr">
                    {saved.phone}
                  </a>
                </dd>
              </>
            )}
            {a.participants.map((p) => (
              <div key={p.userId} className="contents">
                <dt className="text-ink-2">{p.role === "main" ? T.roleMain : T.roleAssistant}</dt>
                <dd>{personName(p.userId)}</dd>
              </div>
            ))}
          </dl>

          {(waiting || decided) && (
            <section className="flex flex-col gap-3 rounded-card border border-dashed border-ink-3 p-3">
              {!decided && (
                <p className="font-medium">
                  {isOwner ? T.waitsForYou : T.waitingFor(ownerName)}
                </p>
              )}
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

          {a.kind === "patient" && !decided && <AppointmentCourse appointmentId={a.id} />}

          {a.kind === "patient" && isOwner && !saved?.name && !waiting && !decided && (
            <p className="text-ink-2">{T.noNameHere}</p>
          )}
          {!isOwner && (
            <p className="text-ink-2">{T.partnerOwns(ownerName)}</p>
          )}
          {!waiting && !decided && installed && (
            <Button
              variant="tinted"
              className="inline-flex items-center justify-center gap-2"
              aria-label={T.addToCalendar}
              title={T.addToCalendar}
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
              <CalendarPlusIcon />
              {T.addToCalendar}
            </Button>
          )}
          {!waiting && !decided && !installed && phone && (
            <button type="button" onClick={() => setInstallOpen(true)} className="text-start text-subhead text-accent">
              {T.installToAddToCalendar}
            </button>
          )}
          {installOpen && (
            <Dialog title={t.pwa.installTitle(settings.appName)} onClose={() => setInstallOpen(false)}>
              <InstallGuide appName={settings.appName} backupFileOn={settings.backupFileOn} onInstalled={() => setInstallOpen(false)} />
            </Dialog>
          )}
          {isOwner && !waiting && !decided && (
            <Button variant="filled" onClick={() => setEditing(true)} {...guard(t.common.edit)}>{t.common.edit}</Button>
          )}
        </div>
      )}
    </Dialog>
  );
}

/** The owner's edit form: procedure, time, the patient's details (on this device), cancel. */
function EditForm({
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
  const { guard } = useNeedsInternet();
  const tz = settings.timeZone;
  const saved = a.patientId ? local.byId.get(a.patientId) : undefined;
  const s = toLocalParts(a.start, tz);
  const startTimes = { date: s.date, from: s.time, to: toLocalParts(a.end, tz).time };
  const [times, setTimes] = useState(startTimes);
  const [newTitle, setNewTitle] = useState(a.title ?? "");
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const [confirmCancel, setConfirmCancel] = useState(false);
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

  async function cancel() {
    setBusy(true);
    const r = await cancelAppointment(a.id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone(T.appointmentCancelled);
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <TitleField value={newTitle} maxLength={settings.titleMaxLength} onChange={setNewTitle} />
      <TimeFields date={times.date} from={times.from} to={times.to} onChange={setTimes} />

      {a.kind === "patient" && a.patientId && (
        <div className="flex flex-col gap-3 rounded-card bg-surface-2 p-3">
          <p>
            {T.patientCode} <span className="font-mono" dir="ltr">{a.patientCode}</span>
          </p>
          <Field label={T.patientName} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <Field label={T.phone} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" dir="ltr" />
          <p className="text-footnote text-ink-2">{T.localOnly}</p>
        </div>
      )}

      <FormError message={error} />
      <Button variant="filled" onClick={save} {...guard(T.saveChanges, busy)}>{T.saveChanges}</Button>
      <Button variant="plain" disabled={busy} onClick={onBack}>{t.common.back}</Button>
      {confirmCancel ? (
        <div className="flex gap-2">
          <Button variant="destructive" className="flex-1" onClick={cancel} {...guard(T.yesCancel, busy)}>{T.yesCancel}</Button>
          <Button variant="tinted" className="flex-1" onClick={() => setConfirmCancel(false)}>{T.keepIt}</Button>
        </div>
      ) : (
        <Button variant="destructive" onClick={() => setConfirmCancel(true)} {...guard(T.cancelAppointment)}>{T.cancelAppointment}</Button>
      )}
    </div>
  );
}
