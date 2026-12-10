/**
 * Turns calendar data from the server into what FullCalendar draws:
 * colored free-time stripes in the background, and appointment blocks on top.
 * A block shows the procedure (title), the time and who's in it: the same for both partners.
 * Patient details (name or code) appear only when the appointment is opened.
 */
import { freeSegments, type Span } from "./free-time";
import type { Appointment, CalendarData, Person, Role } from "./types";

export type CalendarEvent = {
  id?: string;
  start: string;
  end: string;
  title?: string;
  display?: "background";
  classNames: string[];
  editable?: boolean;
  extendedProps?: { appointmentId: string; subtitle: string };
};

const ms = (iso: string) => new Date(iso).getTime();
const iso = (t: number) => new Date(t).toISOString();

/** The busy times of one person: appointments they take part in. */
function busyOf(userId: string, appointments: Appointment[]): Span[] {
  return appointments
    .filter((a) => a.participants.some((p) => p.userId === userId))
    .map((a) => ({ start: ms(a.start), end: ms(a.end) }));
}

function freeOf(userId: string, data: CalendarData): Span[] {
  return data.availability.filter((b) => b.userId === userId).map((b) => ({ start: ms(b.start), end: ms(b.end) }));
}

export function myRole(a: Appointment, meId: string): Role | null {
  return a.participants.find((p) => p.userId === meId)?.role ?? null;
}

/** "Addison Forbes Montgomery" -> "AFM". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/** Shown for appointments booked before titles existed. */
export const NO_TITLE = "Appointment";

/**
 * What to write on an appointment block: the procedure (title), and who takes part,
 * as initials, main first: "AFM + AB". Never the patient.
 * An appointment I'm not in (my partner's own) just says "<partner> is busy".
 */
export function appointmentLabel(a: Appointment, people: Person[]) {
  const meId = people[0]?.id;
  if (!a.participants.some((p) => p.userId === meId)) {
    const other = people.find((p) => p.id !== meId)?.name ?? "Partner";
    return { title: `${other} is busy`, subtitle: "" };
  }
  const title = a.title ?? (a.kind === "personal" ? "Personal" : NO_TITLE);
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "?";
  const subtitle = [...a.participants]
    .sort((x, y) => (x.role === "main" ? -1 : y.role === "main" ? 1 : 0))
    .map((p) => initials(nameOf(p.userId)))
    .join(" + ");
  return { title, subtitle };
}

export function buildEvents(data: CalendarData): CalendarEvent[] {
  const meId = data.me.id;
  const people = data.partner ? [data.me, data.partner] : [data.me];
  const segments = freeSegments(
    { free: freeOf(meId, data), busy: busyOf(meId, data.appointments) },
    data.partner ? { free: freeOf(data.partner.id, data), busy: busyOf(data.partner.id, data.appointments) } : null,
  );

  // Colors alone aren't enough: the partner's free time also says so in words.
  const background: CalendarEvent[] = segments.map((s) => ({
    start: iso(s.start),
    end: iso(s.end),
    display: "background",
    classNames: [`sd-free-${s.kind}`],
    ...(s.kind === "partner" && data.partner ? { title: `${data.partner.name} is free` } : {}),
  }));

  // Only appointments I'm in are drawn. My partner's solo appointments are hidden completely:
  // that time simply isn't shown as their free time (it's counted as busy above).
  // OPEN QUESTION (ask the user, who checks with the friend who requested the app): hide them, or show "<partner> is busy"?
  const appointments: CalendarEvent[] = data.appointments.flatMap((a) => {
    const role = myRole(a, meId);
    const { title, subtitle } = appointmentLabel(a, people);
    if (role === null) return [];
    const style = a.kind === "personal" ? "personal" : role;
    return {
      id: a.id,
      start: a.start,
      end: a.end,
      title,
      classNames: ["sd-appt", `sd-appt-${style}`],
      editable: a.ownerUserId === meId, // only the owner (main) may move or resize it
      extendedProps: { appointmentId: a.id, subtitle },
    } satisfies CalendarEvent;
  });

  return [...background, ...appointments];
}
