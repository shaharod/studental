"use client";
/**
 * Book a patient appointment (with my role and, optionally, my partner).
 * A new patient gets a code from the server; the name and phone typed here are
 * saved ONLY on this device, after the server answers with the code.
 *
 * Every appointment has a title: the procedure. It's shared with my partner, so it may not
 * contain a patient's name (checked here against the names on this device).
 *
 * `isPrivate`: only me, as main, at a time I haven't marked as free. My partner never sees it
 * and my free time isn't changed. Offered when I'm not free (here or in the warning before).
 */
import { useEffect, useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, Choice, Dialog, TimeFields } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import { patientNameIn } from "@/lib/calendar/title";
import type { CalendarSettings, PatientCode, Person, Role } from "@/lib/calendar/types";
import { createAppointment, listPatientCodes, type NotFree } from "@/server/calendar/actions";
import { TitleField } from "./title-field";

const NEW_PATIENT = "new";

export function BookingDialog({
  settings,
  me,
  partner,
  start,
  end,
  isPrivate: privateAtStart = false,
  withPartner: withPartnerAtStart = true,
  local,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  me: Person;
  partner: Person | null;
  start: string;
  end: string;
  isPrivate?: boolean;
  /** Start with "<partner> assists" ticked (default) or not (my partner isn't free then). */
  withPartner?: boolean;
  local: LocalPatients;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const s = toLocalParts(start, settings.timeZone);
  const [times, setTimes] = useState({ date: s.date, from: s.time, to: toLocalParts(end, settings.timeZone).time });
  const [title, setTitle] = useState("");
  const [role, setRole] = useState<Role>("main");
  const [withPartner, setWithPartner] = useState(withPartnerAtStart);
  const [isPrivate, setIsPrivate] = useState(privateAtStart);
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

  /** asPrivate: book only me, without needing free time. withoutPartner: only me, in my own free time. */
  async function book(opts: { asPrivate?: boolean; withoutPartner?: boolean } = {}) {
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    if (!from || !to) return setError("Please check the date and times.");
    if (!title.trim()) return setError("Please write the procedure.");
    // The title is shared: it may not contain one of my patients' names (they stay on this device).
    const names = [...local.names.values(), ...(iOwnPatient && patientId === NEW_PATIENT ? [name] : [])];
    if (patientNameIn(title, names, settings.nameCheckMinLetters)) {
      return setError("The procedure looks like it contains a patient's name. Write the procedure only.");
    }
    const priv = isPrivate || Boolean(opts.asPrivate);
    if (opts.asPrivate) {
      setIsPrivate(true);
      setRole("main");
    }
    if (opts.withoutPartner) setWithPartner(false);
    const partnerToo = !priv && (role === "assistant" || (withPartner && partner !== null && !opts.withoutPartner));
    setBusy(true);
    setError(undefined);
    setNotFree(undefined);
    const result = await createAppointment({
      kind: "patient",
      start: from,
      end: to,
      myRole: priv ? "main" : role,
      withPartner: partnerToo,
      patientId: patientId === NEW_PATIENT ? null : patientId,
      title: title.trim(),
      private: priv,
    });
    if (!result.ok) {
      setBusy(false);
      setNotFree(result.notFree);
      return setError(result.error);
    }
    const patient = result.data.patient;
    // Only now, with the code known, is the name saved: on this device only.
    if (patient && (priv || iOwnPatient) && patientId === NEW_PATIENT && (name.trim() || phone.trim())) {
      await local.save({ patientId: patient.id, code: patient.code, name, phone });
    }
    setBusy(false);
    onDone(patient ? `Booked ${patient.code}.` : "Booked.");
  }

  return (
    <Dialog title={isPrivate ? "New private appointment" : "New appointment"} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <TitleField value={title} maxLength={settings.titleMaxLength} onChange={setTitle} />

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

        {isPrivate ? (
          <p className="rounded-lg bg-zinc-100 p-3 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            Private: only you{partner ? `, ${partner.name} won't see it` : ""}. Your open slots aren&apos;t changed.
          </p>
        ) : (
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
        )}
        {!isPrivate && partner && role === "main" && (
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
        {!isPrivate && role === "assistant" && partner && (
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

        <FormError message={error} />
        {notFree?.me && (
          // I'm not free: a private booking (only me) is possible, or another time.
          <div className="flex flex-col gap-2">
            {role === "main" && (
              <Button variant="primary" disabled={busy} onClick={() => book({ asPrivate: true })}>
                Book as private
              </Button>
            )}
            <Button onClick={() => { setError(undefined); setNotFree(undefined); }}>Pick another time</Button>
          </div>
        )}
        {notFree?.partner && !notFree.me && role === "main" && (
          // Only my partner isn't free: I can still book alone, in my own free time.
          <Button disabled={busy} onClick={() => book({ withoutPartner: true })}>
            Book without {notFree.partner}
          </Button>
        )}
        {!notFree && (
          <Button variant="primary" disabled={busy} onClick={() => book()}>Book</Button>
        )}
      </div>
    </Dialog>
  );
}
