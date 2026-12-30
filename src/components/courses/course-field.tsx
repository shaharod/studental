"use client";
/**
 * The calendar's optional "Course" drop-down: one of MY active courses (personal: my partner
 * never sees it). A past appointment with a course waits for review only under that course.
 *   * CourseField: a plain field (Send a Booking Link).
 *   * CourseRow: a row of a window (New Appointment saves it with the booking).
 *   * AppointmentCourse: for an existing appointment, saved as soon as it changes.
 * Shows nothing when I have no active courses.
 */
import { useT } from "@/lib/i18n/client";
import { useEffect, useState } from "react";
import { getAppointmentCourse, listCourseChoices, setAppointmentCourse, type CourseChoice } from "@/server/courses/actions";
import { SelectField } from "@/components/ui/field";
import { PickRow } from "@/components/ui/field-row";
import { useNeedsInternet } from "@/components/offline/needs-internet";

/** My active courses, loaded once. */
export function useCourseChoices(): CourseChoice[] {
  const [choices, setChoices] = useState<CourseChoice[]>([]);
  useEffect(() => {
    listCourseChoices().then((r) => r.ok && setChoices(r.data), () => {}); // offline: none
  }, []);
  return choices;
}

export function CourseField({
  choices,
  value,
  onChange,
  disabled = false,
}: {
  choices: CourseChoice[];
  /** A course id, or "" for no course. */
  value: string;
  onChange: (courseId: string) => void;
  disabled?: boolean;
}) {
  const t = useT();
  if (choices.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <SelectField label={t.courses.courseOptional} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t.courses.noCourse}</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </SelectField>
      <span className="text-footnote text-ink-2">{t.courses.onlyYou}</span>
    </div>
  );
}

export function CourseRow({
  choices,
  value,
  onChange,
  disabled = false,
}: {
  choices: CourseChoice[];
  /** A course id, or "" for no course. */
  value: string;
  onChange: (courseId: string) => void;
  disabled?: boolean;
}) {
  const t = useT();
  if (choices.length === 0) return null;
  return (
    <PickRow
      icon="cap"
      label={t.courses.courseOptional}
      value={value}
      disabled={disabled}
      options={[{ value: "", label: t.courses.noCourse }, ...choices.map((c) => ({ value: c.id, label: c.name }))]}
      onPick={onChange}
    />
  );
}

/** My course for an existing appointment, a row of its box; saved on change. */
export function AppointmentCourse({ appointmentId }: { appointmentId: string }) {
  const t = useT();
  const { offline } = useNeedsInternet();
  const choices = useCourseChoices();
  const [value, setValue] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    getAppointmentCourse(appointmentId).then((r) => r.ok && setValue(r.data ?? ""), () => {}); // offline: not shown
  }, [appointmentId]);

  if (value === undefined) return null;
  async function change(courseId: string) {
    const before = value;
    setValue(courseId);
    setBusy(true);
    setNote(undefined);
    const r = await setAppointmentCourse(appointmentId, courseId || null);
    setBusy(false);
    if (r.ok) setNote({ ok: true, text: t.courses.courseSaved });
    else {
      setValue(before);
      setNote({ ok: false, text: r.error });
    }
  }
  return (
    <>
      <CourseRow choices={choices} value={choices.some((c) => c.id === value) ? value : ""} onChange={change} disabled={busy || offline} />
      {note && (
        <p role={note.ok ? "status" : "alert"} className={`ps-11.5 pe-3 pb-2.5 text-footnote ${note.ok ? "text-ink-2" : "text-danger"}`}>
          {note.text}
        </p>
      )}
    </>
  );
}
