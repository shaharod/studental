"use client";
/**
 * The calendar's optional "Course" drop-down: one of MY active courses (personal: my partner
 * never sees it). A past appointment with a course waits for review only under that course.
 *   * CourseField: a plain field (the booking dialog saves it with the booking).
 *   * AppointmentCourse: for an existing appointment, saved as soon as it changes.
 * Shows nothing when I have no active courses.
 */
import { useEffect, useState } from "react";
import { getAppointmentCourse, listCourseChoices, setAppointmentCourse, type CourseChoice } from "@/server/courses/actions";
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
  if (choices.length === 0) return null;
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">Course (optional)</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900"
      >
        <option value="">No course</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <span className="text-xs text-zinc-600 dark:text-zinc-400">Only you see this. After the visit, it waits for review in that course.</span>
    </label>
  );
}

/** My course for an existing appointment; saved on change. */
export function AppointmentCourse({ appointmentId }: { appointmentId: string }) {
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
    if (r.ok) setNote({ ok: true, text: "Course saved." });
    else {
      setValue(before);
      setNote({ ok: false, text: r.error });
    }
  }
  return (
    <div className="flex flex-col gap-1">
      <CourseField choices={choices} value={choices.some((c) => c.id === value) ? value : ""} onChange={change} disabled={busy || offline} />
      {note && (
        <p role={note.ok ? "status" : "alert"} className={`text-sm ${note.ok ? "text-green-800 dark:text-green-300" : "text-red-700 dark:text-red-300"}`}>
          {note.text}
        </p>
      )}
    </div>
  );
}
