"use client";
/**
 * Book an appointment: a patient (with my role and, optionally, my partner) or a personal event.
 * A new patient gets a code from the server; the name and phone typed here are
 * saved ONLY on this device, after the server answers with the code.
 */
import { useEffect, useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, Choice, Dialog, TimeFields } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import type { CalendarSettings, PatientCode, Person, Role } from "@/lib/calendar/types";
import { createAppointment, listPatientCodes, type NotFree } from "@/server/calendar/actions";

const NEW_PATIENT = "new";

export function BookingDialog({
  settings,
  me,
  partner,
  start,
  end,
  local,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  me: Person;
  partner: Person | null;
  start: string;
  end: string;
  local: LocalPatients;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const s = toLocalParts(start, settings.timeZone);
  const [times, setTimes] = useState({ date: s.date, from: s.time, to: toLocalParts(end, settings.timeZone).time });
  const [kind, setKind] = useState<"patient" | "personal">("patient");
  const [role, setRole] = useState<Role>("main");
  const [withPartner, setWithPartner] = useState(true);
  const [patientId, setPatientId] = useState(NEW_PATIENT);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [codes, setCodes] = useState<PatientCode[]>([]);
  const [error, setError] = useState<string>();
  const [notFree, setNotFree] = useState<NotFree>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listPatientCodes().then((r) => r.ok && setCodes(r.data));
  }, []);

  // The patient belongs to the MAIN member: me, or my partner when I assist.
  const mainId = role === "main" ? me.id : partner?.id;
  const choosable = codes.filter((c) => c.ownerUserId === mainId);
  const iOwnPatient = role === "main";

  /** markMeFree: also mark this time as free for me. withoutPartner: book only myself. */
  async function book(opts: { markMeFree?: boolean; withoutPartner?: boolean } = {}) {
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    if (!from || !to) return setError("Please check the date and times.");
    const partnerToo = role === "assistant" || (withPartner && partner !== null && !opts.withoutPartner);
    if (opts.withoutPartner) setWithPartner(false);
    setBusy(true);
    setError(undefined);
    setNotFree(undefined);
    const result = await createAppointment(
      kind === "personal"
        ? { kind, start: from, end: to }
        : {
            kind,
            start: from,
            end: to,
            myRole: role,
            withPartner: partnerToo,
            patientId: patientId === NEW_PATIENT ? null : patientId,
            markMeFree: opts.markMeFree,
          },
    );
    if (!result.ok) {
      setBusy(false);
      setNotFree(result.notFree);
      return setError(result.error);
    }
    const patient = result.data.patient;
    // Only now, with the code known, is the name saved: on this device only.
    if (patient && iOwnPatient && patientId === NEW_PATIENT && (name.trim() || phone.trim())) {
      await local.save({ patientId: patient.id, code: patient.code, name, phone });
    }
    setBusy(false);
    onDone(patient ? `Booked ${patient.code}.` : "Booked.");
  }

  return (
    <Dialog title="New appointment" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Choice
          label="Type"
          value={kind}
          onChange={setKind}
          options={[
            { value: "patient", label: "Patient" },
            { value: "personal", label: "Personal" },
          ]}
        />
        <TimeFields
          date={times.date}
          from={times.from}
          to={times.to}
          stepMin={settings.gridMin}
          onChange={(t) => {
            setTimes(t);
            setNotFree(undefined);
          }}
        />

        {kind === "patient" && (
          <>
            <Choice
              label="My role"
              value={role}
              onChange={(r) => {
                setRole(r);
                setPatientId(NEW_PATIENT);
                setNotFree(undefined);
              }}
              options={[
                { value: "main", label: "Main" },
                { value: "assistant", label: "Assistant", disabled: !partner },
              ]}
            />
            {partner && role === "main" && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={withPartner}
                  onChange={(e) => {
                    setWithPartner(e.target.checked);
                    setNotFree(undefined);
                  }}
                />
                {partner.name} assists
              </label>
            )}
            {role === "assistant" && partner && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {partner.name} is the main. The patient belongs to them; they add the name on their own phone.
              </p>
            )}

            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Which patient</span>
              <select
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value={NEW_PATIENT}>New patient</option>
                {choosable.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                    {iOwnPatient && local.names.get(c.id) ? ` · ${local.names.get(c.id)}` : ""}
                  </option>
                ))}
              </select>
            </label>

            {patientId === NEW_PATIENT && iOwnPatient && (
              <div className="flex flex-col gap-3 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/50">
                <Field label="Patient name (optional)" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
                <Field label="Phone (optional)" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" dir="ltr" />
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Saved only on this device. Never sent to the server.
                </p>
              </div>
            )}
          </>
        )}

        <FormError message={error} />
        {notFree && !notFree.partner && notFree.me && (
          // Only I am not free: offer to mark the time free and book in one go.
          <div className="flex flex-col gap-2">
            <Button variant="primary" disabled={busy} onClick={() => book({ markMeFree: true })}>
              Mark me free and book
            </Button>
            <Button onClick={() => { setError(undefined); setNotFree(undefined); }}>Pick another time</Button>
          </div>
        )}
        {notFree?.partner && role === "main" && (
          // My partner isn't free: I can still book alone (then only my free time counts).
          <Button disabled={busy} onClick={() => book({ withoutPartner: true, markMeFree: notFree.me })}>
            {notFree.me ? `Mark me free and book without ${notFree.partner}` : `Book without ${notFree.partner}`}
          </Button>
        )}
        {!notFree && (
          <Button variant="primary" disabled={busy} onClick={() => book()}>Book</Button>
        )}
      </div>
    </Dialog>
  );
}
