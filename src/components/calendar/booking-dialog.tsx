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
 *
 * Order (user, 2026-12-13): my role + "<partner> assists", procedure, date and times, then
 * "Add Patient" (a window: one of my patients, or a new one with name AND phone, both required),
 * then an optional "Add Course".
 */
import { useEffect, useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button, Dialog, TimeFields } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { Segmented } from "@/components/ui/segmented";
import { fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import { patientNameIn } from "@/lib/calendar/title";
import { findLookAlikes } from "@/lib/patients/look-alike";
import type { CalendarSettings, PatientCode, Person, Role } from "@/lib/calendar/types";
import { createAppointment, listPatientCodes, type NotFree } from "@/server/calendar/actions";
import { CourseField, useCourseChoices } from "@/components/courses/course-field";
import { NEW_PATIENT, PatientPicker } from "./patient-picker";
import { TitleField } from "./title-field";

/** No patient chosen yet. */
const NO_PATIENT = "";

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
  const [showCourse, setShowCourse] = useState(false);
  const [role, setRole] = useState<Role>("main");
  const [withPartner, setWithPartner] = useState(withPartnerAtStart);
  /** NO_PATIENT, NEW_PATIENT, or one of the main member's patient ids. */
  const [patientId, setPatientId] = useState(NO_PATIENT);
  const [picking, setPicking] = useState(false);
  const [pickerError, setPickerError] = useState<string>();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  /** null until the server answers. */
  const [codes, setCodes] = useState<PatientCode[] | null>(null);
  const [error, setError] = useState<string>();
  const [notFree, setNotFree] = useState<NotFree>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listPatientCodes().then((r) => setCodes(r.ok ? r.data : []));
  }, []);

  // The patient belongs to the MAIN member: me, or my partner when I assist.
  const mainId = role === "main" ? me.id : partner?.id;
  const choosable = (codes ?? []).filter((c) => c.ownerUserId === mainId);
  const iOwnPatient = role === "main";

  // "Already in My Patients?": my saved patients that look like the new one being typed.
  // Answering "No, someone else" hides those; a different look-alike shows the question again.
  const [notThem, setNotThem] = useState<Set<string>>(new Set());
  const addingNew = patientId === NEW_PATIENT && iOwnPatient;
  const mine = new Set(choosable.map((c) => c.id));
  // Checked while typing in "Add Patient", and again on Book.
  const lookAlikes = iOwnPatient && (addingNew || picking)
    ? findLookAlikes({ name, phone }, local.patients.filter((p) => mine.has(p.patientId)), settings.lookAlike)
        .filter((l) => !notThem.has(l.patient.patientId))
    : [];

  /** withoutPartner: only me, in my own open slot. */
  async function book(opts: { withoutPartner?: boolean } = {}) {
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    if (!from || !to) return setError("Please check the date and times.");
    if (!title.trim()) return setError("Please write the procedure.");
    if (patientId === NO_PATIENT || (addingNew && (!name.trim() || !phone.trim()))) {
      return setError("Please add the patient.");
    }
    if (lookAlikes.length > 0) {
      // (Only if my list arrived after the patient was added.) Ask in the "Add Patient" window.
      setPickerError("Is this one of your patients? Please answer above.");
      return setPicking(true);
    }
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
    if (patient && addingNew) {
      await local.save({ patientId: patient.id, code: patient.code, name, phone });
    }
    setBusy(false);
    onDone(patient ? `Booked ${patient.code}.` : "Booked.");
  }

  function changeRole(r: Role) {
    setRole(r);
    // The patient belongs to the main: as assistant, a new patient of my partner's by default.
    setPatientId(r === "assistant" ? NEW_PATIENT : NO_PATIENT);
    setNotFree(undefined);
  }

  const saved = local.byId.get(patientId);
  const code = choosable.find((c) => c.id === patientId)?.code;
  const chosen =
    patientId === NO_PATIENT
      ? null
      : !iOwnPatient
        ? { main: patientId === NEW_PATIENT ? `New patient of ${partner?.name}` : code, sub: "" }
        : patientId === NEW_PATIENT
          ? { main: name.trim(), sub: `${phone.trim()} · new patient` }
          : { main: saved?.name || code, sub: [saved?.phone, saved?.name ? code : ""].filter(Boolean).join(" · ") };

  return (
    // While "Add Patient" is open, Escape or a tap outside closes only that window.
    <Dialog title="New Appointment" onClose={picking ? () => {} : onClose}>
      <div className="flex flex-col gap-4">
        {partner && (
          <div className="flex items-center gap-3">
            <Segmented
              label="My role"
              value={role}
              onChange={changeRole}
              options={[
                { value: "main", label: "Main" },
                { value: "assistant", label: "Assistant" },
              ]}
              dark
              className="w-48 shrink-0"
            />
            {role === "main" ? (
              <label className="flex min-w-0 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={withPartner}
                  onChange={(e) => {
                    setWithPartner(e.target.checked);
                    setNotFree(undefined);
                  }}
                />
                <span className="truncate">{partner.name} assists</span>
              </label>
            ) : (
              <span className="truncate text-sm text-zinc-600 dark:text-zinc-400">{partner.name} is the main</span>
            )}
          </div>
        )}

        <TitleField
          value={title}
          maxLength={settings.titleMaxLength}
          onChange={setTitle}
          first={courses.find((c) => c.id === courseId)?.procedures}
          labelInside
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

        {chosen ? (
          <div role="group" aria-label="Patient" className="flex items-center gap-3 rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{chosen.main}</p>
              {chosen.sub && <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">{chosen.sub}</p>}
            </div>
            <Button className="shrink-0 px-3 py-1 text-sm" onClick={() => setPicking(true)}>Change</Button>
          </div>
        ) : (
          // Waits for my patient codes and this device's list: the look-alike check and the search need both.
          <Button disabled={codes === null || !(local.ready || local.unavailable)} onClick={() => setPicking(true)}>+ Add Patient</Button>
        )}

        {courses.length > 0 &&
          (showCourse || courseId ? (
            <CourseField choices={courses} value={courseId} onChange={setCourseId} />
          ) : (
            <Button onClick={() => setShowCourse(true)}>+ Add Course</Button>
          ))}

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

      {picking && (
        <PatientPicker
          iOwnPatient={iOwnPatient}
          partnerName={partner?.name ?? ""}
          choosable={choosable}
          local={local}
          name={name}
          phone={phone}
          onName={setName}
          onPhone={setPhone}
          lookAlikes={lookAlikes}
          onNotThem={() => setNotThem((prev) => new Set([...prev, ...lookAlikes.map((l) => l.patient.patientId)]))}
          onChoose={(id) => {
            setPatientId(id);
            setPicking(false);
            setPickerError(undefined);
            setError(undefined);
          }}
          error={pickerError}
          onClose={() => {
            setPicking(false);
            setPickerError(undefined);
          }}
        />
      )}
    </Dialog>
  );
}
