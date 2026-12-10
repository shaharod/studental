"use client";
/** Details of one appointment: who, when, the patient (name only if it's mine, on this device); change time; cancel. */
import { useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, Dialog, TimeFields } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { appointmentLabel, myRole } from "@/lib/calendar/events";
import { formatRange, fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import type { Appointment, CalendarSettings, Person } from "@/lib/calendar/types";
import { cancelAppointment, moveAppointment } from "@/server/calendar/actions";

export function AppointmentDialog({
  settings,
  appointment: a,
  me,
  partner,
  local,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  appointment: Appointment;
  me: Person;
  partner: Person | null;
  local: LocalPatients;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const tz = settings.timeZone;
  const role = myRole(a, me.id);
  const { title } = appointmentLabel(a, me.id, local.names);
  const isMine = a.ownerUserId === me.id;
  const saved = a.patientId ? local.byId.get(a.patientId) : undefined;

  const s = toLocalParts(a.start, tz);
  const [times, setTimes] = useState({ date: s.date, from: s.time, to: toLocalParts(a.end, tz).time });
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const personName = (id: string) => (id === me.id ? `${me.name} (me)` : id === partner?.id ? partner.name : "—");

  async function saveTime() {
    const from = fromLocalParts(times.date, times.from, tz);
    const to = fromLocalParts(times.date, times.to, tz);
    if (!from || !to) return setError("Please check the date and times.");
    setBusy(true);
    const r = await moveAppointment(a.id, from, to);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone("Time changed.");
  }

  async function cancel() {
    setBusy(true);
    const r = await cancelAppointment(a.id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone("Appointment cancelled.");
  }

  async function saveDetails() {
    if (!a.patientId || !a.patientCode) return;
    await local.save({ patientId: a.patientId, code: a.patientCode, name, phone });
    onDone("Saved on this device.");
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <div className="flex flex-col gap-1">
          <p>{formatRange(a.start, a.end, tz, settings.locale)}</p>
          {a.kind === "patient" && <p>Patient code: <span className="font-mono" dir="ltr">{a.patientCode}</span></p>}
          {a.participants.map((p) => (
            <p key={p.userId}>
              {p.role === "main" ? "Main" : "Assistant"}: {personName(p.userId)}
            </p>
          ))}
        </div>

        {a.kind === "patient" && isMine && a.patientId && (
          <div className="flex flex-col gap-3 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/50">
            <Field label="Patient name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            <Field label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" dir="ltr" />
            {saved?.phone && (
              <a href={`tel:${saved.phone}`} className="text-blue-700 underline dark:text-blue-300" dir="ltr">
                Call {saved.phone}
              </a>
            )}
            <p className="text-xs text-zinc-600 dark:text-zinc-400">Saved only on this device. Never sent to the server.</p>
            <Button onClick={saveDetails}>Save on this device</Button>
          </div>
        )}
        {a.kind === "patient" && !isMine && (
          <p className="text-zinc-600 dark:text-zinc-400">The patient&apos;s name is on {partner?.name ?? "the owner"}&apos;s phone.</p>
        )}

        {role && (
          <>
            <TimeFields date={times.date} from={times.from} to={times.to} stepMin={settings.gridMin} onChange={setTimes} />
            <FormError message={error} />
            <Button variant="primary" disabled={busy} onClick={saveTime}>Save new time</Button>
            {confirmCancel ? (
              <div className="flex gap-2">
                <Button variant="danger" className="flex-1" disabled={busy} onClick={cancel}>Yes, cancel it</Button>
                <Button className="flex-1" onClick={() => setConfirmCancel(false)}>Keep it</Button>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setConfirmCancel(true)}>Cancel appointment</Button>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
