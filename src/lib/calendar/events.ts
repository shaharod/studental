/**
 * Turns calendar data from the server into what FullCalendar draws:
 * colored free-time stripes in the background, and appointment blocks on top.
 * Patient names come from THIS device's list (`names`); otherwise the code is shown.
 */
import { freeSegments, type Span } from "./free-time";
import type { Appointment, CalendarData, Role } from "./types";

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

/** What to write on an appointment block. */
export function appointmentLabel(a: Appointment, meId: string, names: ReadonlyMap<string, string>) {
  const role = myRole(a, meId);
  if (a.kind === "personal") {
    return a.ownerUserId === meId ? { title: "Personal", subtitle: "" } : { title: "Busy", subtitle: "Partner" };
  }
  const localName = a.patientId ? names.get(a.patientId) : undefined;
  const title = (a.ownerUserId === meId && localName) || a.patientCode || "Patient";
  const subtitle = role === "main" ? "Main" : role === "assistant" ? "Assistant" : "Partner's patient";
  return { title, subtitle };
}

export function buildEvents(data: CalendarData, names: ReadonlyMap<string, string>): CalendarEvent[] {
  const meId = data.me.id;
  const segments = freeSegments(
    { free: freeOf(meId, data), busy: busyOf(meId, data.appointments) },
    data.partner ? { free: freeOf(data.partner.id, data), busy: busyOf(data.partner.id, data.appointments) } : null,
  );

  const background: CalendarEvent[] = segments.map((s) => ({
    start: iso(s.start),
    end: iso(s.end),
    display: "background",
    classNames: [`sd-free-${s.kind}`],
  }));

  const appointments: CalendarEvent[] = data.appointments.map((a) => {
    const role = myRole(a, meId);
    const { title, subtitle } = appointmentLabel(a, meId, names);
    const style =
      a.kind === "personal" ? (a.ownerUserId === meId ? "personal" : "busy") : role ? role : "partner";
    return {
      id: a.id,
      start: a.start,
      end: a.end,
      title,
      classNames: ["sd-appt", `sd-appt-${style}`],
      editable: role !== null, // only people in the appointment can move it
      extendedProps: { appointmentId: a.id, subtitle },
    };
  });

  return [...background, ...appointments];
}
