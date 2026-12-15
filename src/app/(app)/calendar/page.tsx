import { CalendarView, type CalendarFocus } from "@/components/calendar/calendar-view";
import { CALENDAR_FOCUS } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { loadCalendarShow } from "@/server/calendar/actions";
import { calendarSettings } from "@/server/calendar/settings";
import { z } from "zod";

const focusShape = z.object({
  appointmentId: z.uuid(),
  at: z.iso.datetime({ offset: true }),
  patientCode: z.string().min(1).max(40).optional(),
  courseId: z.uuid().optional(),
});

// The shared calendar. From a patient's or a course's page it may open one appointment.
export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const user = await requireUser();
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const parsed = focusShape.safeParse({
    appointmentId: one(q[CALENDAR_FOCUS.appointment]),
    at: one(q[CALENDAR_FOCUS.at]),
    patientCode: one(q[CALENDAR_FOCUS.patient]),
    courseId: one(q[CALENDAR_FOCUS.course]),
  });
  const focus: CalendarFocus | null = parsed.success ? parsed.data : null;
  const show = await loadCalendarShow();
  return <CalendarView settings={calendarSettings()} userId={user.id} focus={focus} initialShow={show} />;
}
