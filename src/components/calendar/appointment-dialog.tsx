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
 *  - "Add to Calendar" (main and assistant, scheduled appointments only) puts a one-time copy in
 *    the user's own calendar app: procedure + patient code, never a name. Works offline.
 */
import Link from "next/link";
import { useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, Dialog, TimeFields } from "@/components/ui/dialog";
import { Field, FormError, REQUIRED_MISSING } from "@/components/ui/form";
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
import { ADD_TO_CALENDAR_TEXT } from "@/lib/calendar/add-to-calendar-text";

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
  const { guard } = useNeedsInternet();
  const tz = settings.timeZone;
  const { title } = appointmentLabel(a, partner ? [me, partner] : [me]);
  const isOwner = a.ownerUserId === me.id;
  const saved = a.patientId ? local.byId.get(a.patientId) : undefined;
  const [editing, setEditing] = useState(false);
  const waiting = a.status === "requested";
  /** Approved or declined here: the reply for the patient is showing. */
  const [decided, setDecided] = useState(false);

  const personName = (id: string) =>
    id === me.id ? `${me.name} (me)` : id === partner?.id ? partner.name : (others?.find((o) => o.id === id)?.name ?? "—");
  const ownerName = a.ownerUserId === partner?.id ? partner.name : "the main";

  return (
    <Dialog title={waiting || decided ? `Booking Request · ${title}` : title} onClose={onClose}>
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
            <dt className="text-ink-2">When</dt>
            <dd>{formatRange(a.start, a.end, tz, settings.formatLocale)}</dd>
            {a.kind === "patient" && (
              <>
                <dt className="text-ink-2">Patient</dt>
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
                <dt className="text-ink-2">Phone</dt>
                <dd>
                  <a href={`tel:${saved.phone}`} className="text-accent" dir="ltr">
                    {saved.phone}
                  </a>
                </dd>
              </>
            )}
            {a.participants.map((p) => (
              <div key={p.userId} className="contents">
                <dt className="text-ink-2">{p.role === "main" ? "Main" : "Assistant"}</dt>
                <dd>{personName(p.userId)}</dd>
              </div>
            ))}
          </dl>

          {(waiting || decided) && (
            <section className="flex flex-col gap-3 rounded-card border border-dashed border-ink-3 p-3">
              {!decided && (
                <p className="font-medium">
                  {isOwner ? "The patient asked for this time. It waits for your approval." : `Waiting for ${ownerName} to approve.`}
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
            <p className="text-ink-2">No patient name on this device yet. Add it with Edit.</p>
          )}
          {!isOwner && (
            <p className="text-ink-2">
              The patient&apos;s details are on {ownerName}&apos;s device. Only {ownerName} can change this appointment.
            </p>
          )}
          {!waiting && !decided && (
            <Button
              variant="tinted"
              className="inline-flex items-center justify-center gap-2"
              aria-label={ADD_TO_CALENDAR_TEXT.button}
              title={ADD_TO_CALENDAR_TEXT.button}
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
                )
              }
            >
              <CalendarPlusIcon />
              {ADD_TO_CALENDAR_TEXT.button}
            </Button>
          )}
          {isOwner && !waiting && !decided && (
            <Button variant="filled" onClick={() => setEditing(true)} {...guard("Edit")}>Edit</Button>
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
    if (!from || !to) return setError("Please check the date and times.");
    const titleChanged = newTitle.trim() !== (a.title ?? "");
    const timeChanged = JSON.stringify(times) !== JSON.stringify(startTimes);
    const detailsChanged = name.trim() !== (saved?.name ?? "") || phone.trim() !== (saved?.phone ?? "");
    if (titleChanged) {
      if (!newTitle.trim()) return setError(REQUIRED_MISSING);
      if (patientNameIn(newTitle, [...local.names.values(), name], settings.nameCheckMinLetters)) {
        return setError("The procedure looks like it contains a patient's name. Write the procedure only.");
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
    onDone("Changes saved.");
  }

  async function cancel() {
    setBusy(true);
    const r = await cancelAppointment(a.id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone("Appointment cancelled.");
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <TitleField value={newTitle} maxLength={settings.titleMaxLength} onChange={setNewTitle} />
      <TimeFields date={times.date} from={times.from} to={times.to} onChange={setTimes} />

      {a.kind === "patient" && a.patientId && (
        <div className="flex flex-col gap-3 rounded-card bg-surface-2 p-3">
          <p>
            Patient code: <span className="font-mono" dir="ltr">{a.patientCode}</span>
          </p>
          <Field label="Patient name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <Field label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" dir="ltr" />
          <p className="text-footnote text-ink-2">Name and phone are saved only on this device. Never sent to the server.</p>
        </div>
      )}

      <FormError message={error} />
      <Button variant="filled" onClick={save} {...guard("Save changes", busy)}>Save changes</Button>
      <Button variant="plain" disabled={busy} onClick={onBack}>Back</Button>
      {confirmCancel ? (
        <div className="flex gap-2">
          <Button variant="destructive" className="flex-1" onClick={cancel} {...guard("Yes, cancel it", busy)}>Yes, cancel it</Button>
          <Button variant="tinted" className="flex-1" onClick={() => setConfirmCancel(false)}>Keep it</Button>
        </div>
      ) : (
        <Button variant="destructive" onClick={() => setConfirmCancel(true)} {...guard("Cancel appointment")}>Cancel appointment</Button>
      )}
    </div>
  );
}
