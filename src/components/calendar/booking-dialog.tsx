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
 * "Already in My Patients?" suggestion: "Use this patient", or just go on (= someone else;
 * user, 2026-12-13: no "No, someone else" button, nothing waits for an answer).
 *
 * Order (redesign 2): date and times; Main | Assistant and "With" (optional as main, required as
 * assistant; only partners open with me at that time are listed); procedure; patient (one of mine,
 * or a new one with name AND phone, both required); my course, optional. ✓ books.
 */
import { useT } from "@/lib/i18n/client";
import { useEffect, useRef, useState } from "react";
import type { LocalPatients } from "@/components/patients/use-local-patients";
import { Button } from "@/components/ui/button";
import { FieldGroup, PickRow } from "@/components/ui/field-row";
import { Segmented } from "@/components/ui/segmented";
import { Window } from "@/components/ui/window";
import { fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import { patientNameIn } from "@/lib/calendar/title";
import { findLookAlikes } from "@/lib/patients/look-alike";
import type { CalendarSettings, PatientCode, Person, Role } from "@/lib/calendar/types";
import { createAppointment, listPatientCodes, openPartnersAt, type NotFree } from "@/server/calendar/actions";
import { CourseRow, useCourseChoices } from "@/components/courses/course-field";
import { NEW_PATIENT, NewPatientWindow, PatientRow } from "./patient-picker";
import { TitleRow } from "./title-field";
import { TimeRows, WindowError } from "./window-parts";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";

/** No patient chosen yet. */
const NO_PATIENT = "";
/** "With": no partner. */
const NO_PARTNER = "";

/** An appointment just booked with one of my patients. */
export type BookedVisit = { appointmentId: string; patientId: string; start: string; end: string };

export function BookingDialog({
  settings,
  me,
  partners,
  partnerId: partnerAtStart,
  start,
  end,
  withPartner: withPartnerAtStart = true,
  local,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  me: Person;
  /** All my partners (the "With" list shows those open with me at the chosen time). */
  partners: Person[];
  /** The partner chosen at the start (e.g. the first one shown in the green slot tapped). */
  partnerId?: string;
  start: string;
  end: string;
  /** false: start with no partner (none is open with me then). */
  withPartner?: boolean;
  local: LocalPatients;
  onClose: () => void;
  /** Booked. `mine`: the new appointment, when the patient is mine (I can send them the message). */
  onDone: (message: string, mine?: BookedVisit) => void;
}) {
  const t = useT();
  const T = t.calendar;
  const { offline, guard } = useNeedsInternet();
  const s = toLocalParts(start, settings.timeZone);
  const [times, setTimes] = useState({ date: s.date, from: s.time, to: toLocalParts(end, settings.timeZone).time });
  const [title, setTitle] = useState("");
  const courses = useCourseChoices();
  const [courseId, setCourseId] = useState("");
  const [role, setRole] = useState<Role>("main");
  /** "With": a partner's id, or NO_PARTNER. */
  const [withId, setWithId] = useState(withPartnerAtStart ? (partnerAtStart ?? NO_PARTNER) : NO_PARTNER);
  /** The last answer to "who is open with me", for the times in `key`. */
  const [checked, setChecked] = useState<{ key: string; ids: string[] }>();
  /** The partner taken out of "With" because they aren't open at the new time (a short note says so). */
  const [dropped, setDropped] = useState<string>();
  // Read by the check below without re-running it (the calendar passes a new list on every reload).
  const latest = useRef({ role, withId, partners });
  useEffect(() => {
    latest.current = { role, withId, partners };
  });
  /** NO_PATIENT, NEW_PATIENT, or one of the main member's patient ids. */
  const [patientId, setPatientId] = useState(NO_PATIENT);
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  /** null until the server answers. */
  const [codes, setCodes] = useState<PatientCode[] | null>(null);
  const [error, setError] = useState<string>();
  const [notFree, setNotFree] = useState<NotFree>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listPatientCodes().then((r) => setCodes(r.ok ? r.data : []), () => setCodes([]));
  }, []);

  // Who is open with me at the chosen time (asked again, after a short pause, when the times change).
  const hasPartners = partners.length > 0;
  const partnerKey = partners.map((p) => p.id).join(",");
  const timesKey = `${times.date} ${times.from} ${times.to}`;
  /** Partners open with me for the whole chosen time; null while checking. */
  const openIds = checked?.key === timesKey ? checked.ids : null;
  useEffect(() => {
    if (!hasPartners) return;
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    let live = true;
    const timer = setTimeout(async () => {
      const r = from && to && Date.parse(from) < Date.parse(to) ? await openPartnersAt(from, to).catch(() => null) : null;
      if (!live) return;
      const open = r?.ok ? r.data : [];
      setChecked({ key: timesKey, ids: open });
      // The chosen partner isn't open now: as main, go on without them (and say so); as assistant, the first open one.
      const now = latest.current;
      if (now.withId === NO_PARTNER || open.includes(now.withId)) return;
      if (now.role === "assistant") {
        setWithId(open[0] ?? NO_PARTNER);
        setPatientId(NEW_PATIENT);
      } else {
        setWithId(NO_PARTNER);
        setDropped(now.partners.find((p) => p.id === now.withId)?.name);
      }
    }, settings.partnerCheckDelayMs);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [hasPartners, partnerKey, timesKey, times.date, times.from, times.to, settings.timeZone, settings.partnerCheckDelayMs]);

  const partner = partners.find((p) => p.id === withId) ?? null;
  // While checking, the chosen partner stays listed (so the box doesn't flicker).
  const listed = partners.filter((p) => (openIds ? openIds.includes(p.id) : p.id === withId));

  // The patient belongs to the MAIN member: me, or my partner when I assist.
  const mainId = role === "main" ? me.id : partner?.id;
  const choosable = (codes ?? []).filter((c) => c.ownerUserId === mainId);
  const iOwnPatient = role === "main";

  // "Already in My Patients?": my saved patients that look like the new one being typed.
  const addingNew = patientId === NEW_PATIENT && iOwnPatient;
  const mine = new Set(choosable.map((c) => c.id));
  const lookAlikes = iOwnPatient && picking
    ? findLookAlikes({ name, phone }, local.patients.filter((p) => mine.has(p.patientId)), settings.lookAlike)
    : [];

  /** withoutPartner: only me, in my own open slot. */
  async function book(opts: { withoutPartner?: boolean } = {}) {
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    if (!from || !to) return setError(T.checkDateTimes);
    if (!title.trim()) return setError(t.common.requiredMissing);
    if (patientId === NO_PATIENT || (addingNew && !local.namesOff && (!name.trim() || !phone.trim()))) {
      return setError(t.common.requiredMissing);
    }
    // The title is shared: it may not contain one of my patients' names (they stay on this device).
    const names = [...local.names.values(), ...(iOwnPatient && patientId === NEW_PATIENT ? [name] : [])];
    if (patientNameIn(title, names, settings.nameCheckMinLetters)) {
      return setError(T.nameInTitle);
    }
    if (role === "assistant" && !partner) return setError(t.common.requiredMissing);
    if (opts.withoutPartner) setWithId(NO_PARTNER);
    const partnerToo = partner !== null && !opts.withoutPartner;
    setBusy(true);
    setError(undefined);
    setNotFree(undefined);
    const result = await createAppointment({
      kind: "patient",
      start: from,
      end: to,
      myRole: role,
      withPartner: partnerToo,
      partnerId: partnerToo ? partner.id : null,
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
    if (patient && addingNew && !local.namesOff) {
      await local.save({ patientId: patient.id, code: patient.code, name, phone });
    }
    setBusy(false);
    onDone(
      T.booked(patient ? patient.code : null),
      patient && iOwnPatient ? { appointmentId: result.data.appointmentId, patientId: patient.id, start: from, end: to } : undefined,
    );
  }

  function changeRole(r: Role) {
    setRole(r);
    // The patient belongs to the main: as assistant, a new patient of my partner's by default.
    setPatientId(r === "assistant" ? NEW_PATIENT : NO_PATIENT);
    // As assistant a partner is required: the first open one when none is chosen.
    if (r === "assistant" && withId === NO_PARTNER && openIds?.[0]) setWithId(openIds[0]);
    setNotFree(undefined);
  }

  function changeWith(id: string) {
    setWithId(id);
    setDropped(undefined);
    setNotFree(undefined);
    // As assistant, the patient is the partner's: another partner means another patient.
    if (role === "assistant") setPatientId(NEW_PATIENT);
  }

  const saved = local.byId.get(patientId);
  const code = choosable.find((c) => c.id === patientId)?.code;
  const chosen =
    patientId === NO_PATIENT
      ? null
      : !iOwnPatient
        ? { main: patientId === NEW_PATIENT ? T.newPatientOf(partner?.name ?? "") : code, sub: "" }
        : patientId === NEW_PATIENT
          ? { main: local.namesOff ? T.newPatient : name.trim(), sub: T.newPatientSub(phone.trim()) }
          : { main: saved?.name || code, sub: saved?.name ? saved.phone : "" };

  const partnerOptions = listed.map((p) => ({ value: p.id, label: p.fullName || p.name, detail: openIds?.includes(p.id) ? T.openThen : undefined }));

  return (
    // While "Add Patient" is open, Escape or a tap outside closes only that window.
    <Window
      title={T.newAppointment}
      onClose={picking ? () => {} : onClose}
      done={notFree ? undefined : { label: offline ? t.offline.needsInternetFor(T.book) : T.book, disabled: offline || busy, onClick: () => book() }}
    >
      {error && (
        <div className="flex flex-col gap-3">
          <WindowError message={error} />
          {/* I have no open slot then: pick another time (or add an open slot first). */}
          {notFree?.me && <Button variant="tinted" onClick={() => { setError(undefined); setNotFree(undefined); }}>{T.pickAnother}</Button>}
          {/* Only my partner isn't free: I can still book alone, in my own free time. */}
          {notFree?.partner && !notFree.me && role === "main" && (
            <Button variant="tinted" onClick={() => book({ withoutPartner: true })} {...guard(T.bookWithoutNamed(notFree.partner), busy)}>
              {T.bookWithoutNamed(notFree.partner)}
            </Button>
          )}
        </div>
      )}

      <TimeRows
        date={times.date}
        from={times.from}
        to={times.to}
        onChange={(t) => {
          setTimes(t);
          setDropped(undefined);
          setNotFree(undefined);
        }}
      />

      {hasPartners && (
        <FieldGroup note={dropped ? T.noOpenNamed(dropped) : role === "assistant" && openIds && listed.length === 0 ? T.noPartnerOpenWithYou : undefined}>
          <div className="px-2 py-1.5">
            <Segmented
              label={T.myRole}
              value={role}
              onChange={changeRole}
              options={[
                { value: "main", label: T.roleMain, icon: "main" },
                { value: "assistant", label: T.roleAssistant, icon: "assistant" },
              ]}
            />
          </div>
          <PickRow
            icon="people"
            label={T.with}
            value={role === "assistant" && withId === NO_PARTNER ? null : withId}
            options={role === "main" ? [...partnerOptions, { value: NO_PARTNER, label: T.noPartner }] : partnerOptions}
            placeholder={openIds ? T.noPartnerOpenOption : T.checking}
            missing={role === "assistant" && withId === NO_PARTNER}
            disabled={role === "assistant" && listed.length === 0}
            onPick={changeWith}
          />
        </FieldGroup>
      )}

      <TitleRow value={title} maxLength={settings.titleMaxLength} onChange={setTitle} first={courses.find((c) => c.id === courseId)?.procedures} />

      <FieldGroup note={iOwnPatient ? undefined : T.partnerIsMain(partner?.name ?? "")}>
        <PatientRow
          chosen={chosen && { main: chosen.main ?? "", sub: chosen.sub }}
          chosenId={patientId}
          iOwnPatient={iOwnPatient}
          choosable={choosable}
          local={local}
          // Waits for my patient codes and this device's list: the look-alike check and the search need both.
          disabled={codes === null || !(local.ready || local.unavailable)}
          onChoose={(id) => {
            setPatientId(id);
            setError(undefined);
          }}
          onNew={() => {
            if (!local.namesOff) return setPicking(true);
            setPatientId(NEW_PATIENT); // codes only: nothing to type
            setError(undefined);
          }}
        />
      </FieldGroup>

      {courses.length > 0 && (
        <FieldGroup note={t.courses.onlyYou}>
          <CourseRow choices={courses} value={courseId} onChange={setCourseId} />
        </FieldGroup>
      )}
      <NeedsInternetNote className="px-1" />

      {picking && (
        <NewPatientWindow
          syncOnHere={local.syncOnHere}
          name={name}
          phone={phone}
          onName={setName}
          onPhone={setPhone}
          lookAlikes={lookAlikes}
          onChoose={(id) => {
            setPatientId(id);
            setPicking(false);
            setError(undefined);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </Window>
  );
}
