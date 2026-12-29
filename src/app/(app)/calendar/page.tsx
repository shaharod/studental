import { CalendarView, type CalendarFocus } from "@/components/calendar/calendar-view";
import { CALENDAR_FOCUS } from "@/lib/app-routes";
import { requireUser } from "@/server/auth/session";
import { appConfig } from "@/config/app.config";
import { weekOf } from "@/lib/calendar/copy-week";
import { fetchCalendar, loadCalendarShow } from "@/server/calendar/actions";
import { listBookingRequests } from "@/server/booking/actions";
import { calendarSettings } from "@/server/calendar/settings";
import { z } from "@/lib/zod";
import { getLocale } from "@/lib/i18n/server";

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
  // The waiting booking requests too: an Approve / Decline given offline (O2) builds the patient's reply from them.
  const [show, first, requests] = await Promise.all([loadCalendarShow(), loadFirstWeek(focus?.at), listBookingRequests()]);
  return (
    <CalendarView
      settings={calendarSettings(await getLocale())}
      userId={user.id}
      focus={focus}
      initialShow={show}
      initialData={first}
      requests={requests.ok ? requests.data : []}
    />
  );
}

/**
 * The week the calendar opens on (today's, or the focused appointment's), loaded with the page so
 * its appointments show at once instead of after a second trip. Null if it fails: the calendar
 * then loads it itself.
 */
async function loadFirstWeek(focusAt: string | undefined) {
  const { timeZone, weekStart } = appConfig.calendar;
  const week = weekOf(focusAt ?? new Date().toISOString(), timeZone, weekStart);
  const r = await fetchCalendar(week.start, week.end);
  return r.ok ? { ...week, data: r.data, loadedAt: Date.now() } : null;
}
