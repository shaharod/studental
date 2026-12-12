"use client";
/**
 * Book a patient appointment (with my role and, optionally, my partner).
 * A new patient gets a code from the server; the name and phone typed here are
 * saved ONLY on this device, after the server answers with the code.
 *
 * Every appointment has a title: the procedure. It's shared with my partner, so it may not
 * contain a patient's name (checked here against the names on this device).
 *
 * No private bookings for now (2026-12-12, user's decision): every booking is in an open slot.
 *
 * A new patient who looks like one I already have (same phone, same or similar name) gets an
 * "Already in My Patients?" question first, so nobody is added twice (user, 2026-12-13).
 */
import { useEffect, useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, Choice, Dialog, TimeFields } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import { patientNameIn } from "@/lib/calendar/title";
import { findLookAlikes, type LookAlikeReason } from "@/lib/patients/look-alike";
import type { CalendarSettings, PatientCode, Person, Role } from "@/lib/calendar/types";
import { createAppointment, listPatientCodes, type NotFree } from "@/server/calendar/actions";
import { CourseField, useCourseChoices } from "@/components/courses/course-field";
import { TitleField } from "./title-field";

const NEW_PATIENT = "new";

export function BookingDialog({
  settings,
  me,
  partner,
  start,
  end,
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
  /** Start with "<partner> assists" ticked (default) or not (my partner isn't free then). */
  withPartner?: boolean;
  local: LocalPatients;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const s = toLocalParts(start, settings.timeZone);
  const [times, setTimes] = useState({ date: s.date, from: s.time, to: toLocalParts(end, settings.timeZone).time });
  const [title, setTitle] = useState("");
  const courses = useCourseChoices();
  const [courseId, setCourseId] = useState("");
  const [role, setRole] = useState<Role>("main");
  const [withPartner, setWithPartner] = useState(withPartnerAtStart);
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

  // "Already in My Patients?": my saved patients that look like the new one being typed.
  // Answering "No, someone else" hides those; a different look-alike shows the question again.
  const [notThem, setNotThem] = useState<Set<string>>(new Set());
  const addingNew = patientId === NEW_PATIENT && iOwnPatient;
  const mine = new Set(choosable.map((c) => c.id));
  const lookAlikes = addingNew
    ? findLookAlikes({ name, phone }, local.patients.filter((p) => mine.has(p.patientId)), settings.lookAlike)
        .filter((l) => !notThem.has(l.patient.patientId))
    : [];

  /** withoutPartner: only me, in my own open slot. */
  async function book(opts: { withoutPartner?: boolean } = {}) {
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    if (!from || !to) return setError("Please check the date and times.");
    if (!title.trim()) return setError("Please write the procedure.");
    if (lookAlikes.length > 0) return setError("Is this one of your patients? Please answer above.");
    // The title is shared: it may not contain one of my patients' names (they stay on this device).
    const names = [...local.names.values(), ...(iOwnPatient && patientId === NEW_PATIENT ? [name] : [])];
    if (patientNameIn(title, names, settings.nameCheckMinLetters)) {
      return setError("The procedure looks like it contains a patient's name. Write the procedure only.");
    }
    if (opts.withoutPartner) setWithPartner(false);
    const partnerToo = (role === "assistant" || (withPartner && partner !== null && !opts.withoutPartner));
    setBusy(true);
    setError(undefined);
    setNotFree(undefined);
    const result = await createAppointment({
      kind: "patient",
      start: from,
      end: to,
      myRole: role,
      withPartner: partnerToo,
      patientId: patientId === NEW_PATIENT ? null : patientId,
      title: title.trim(),
      courseId: courseId || null,
    });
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
    <Dialog title="New Appointment" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <CourseField choices={courses} value={courseId} onChange={setCourseId} />
        <TitleField
          value={title}
          maxLength={settings.titleMaxLength}
          onChange={setTitle}
          first={courses.find((c) => c.id === courseId)?.procedures}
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
            {partner.name} is the main. The patient belongs to them; they add the name on their own device.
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
            {lookAlikes.length > 0 && (
              <LookAlikeBox
                lookAlikes={lookAlikes}
                onUse={(id) => {
                  setPatientId(id);
                  setError(undefined);
                }}
                onNotThem={() => {
                  setNotThem((prev) => new Set([...prev, ...lookAlikes.map((l) => l.patient.patientId)]));
                  setError(undefined);
                }}
              />
            )}
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {local.syncOnHere
                ? "Saved on this device, and sent locked to your other devices. Nobody else can read it."
                : "Saved only on this device. Never sent to the server."}
            </p>
          </div>
        )}

        <FormError message={error} />
        {notFree?.me && (
          // I have no open slot then: pick another time (or add an open slot first).
          <div className="flex flex-col gap-2">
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

const REASON_TEXT: Record<LookAlikeReason, string> = {
  phone: "Same phone",
  name: "Same name",
  similarName: "Similar name",
};

/** "Already in My Patients?": pick one of the look-alikes, or say it's someone else. */
function LookAlikeBox({
  lookAlikes,
  onUse,
  onNotThem,
}: {
  lookAlikes: ReturnType<typeof findLookAlikes>;
  onUse: (patientId: string) => void;
  onNotThem: () => void;
}) {
  return (
    <div role="group" aria-label="Already in My Patients?" className="flex flex-col gap-2 rounded-lg border border-zinc-400 bg-white p-3 dark:border-zinc-500 dark:bg-zinc-900">
      <p className="text-sm font-semibold">Already in My Patients?</p>
      <ul className="flex flex-col gap-2">
        {lookAlikes.map(({ patient, reason }) => (
          <li key={patient.patientId} className="flex items-center gap-3">
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-medium">{patient.name || "No name yet"}</p>
              <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">
                {[patient.phone, patient.code, REASON_TEXT[reason]].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Button className="shrink-0 px-3 py-1 text-sm" onClick={() => onUse(patient.patientId)}>
              Use this patient
            </Button>
          </li>
        ))}
      </ul>
      <Button className="self-start px-3 py-1 text-sm" onClick={onNotThem}>
        No, someone else
      </Button>
    </div>
  );
}
