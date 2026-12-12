/** Pages inside the app (after login). */
export const APP_ROUTES = {
  calendar: "/",
  patients: "/patients",
  courses: "/courses",
  account: "/account",
} as const;

/** One of my patients' page, by code. */
export function patientRoute(code: string): string {
  return `${APP_ROUTES.patients}/${encodeURIComponent(code)}`;
}

/** One of my courses' page, by id. */
export function courseRoute(id: string): string {
  return `${APP_ROUTES.courses}/${encodeURIComponent(id)}`;
}

/** Web-address names the calendar reads to open one appointment (from a patient's page). */
export const CALENDAR_FOCUS = { appointment: "appointment", at: "at", patient: "patient", course: "course" } as const;

/** The calendar, on the week of this appointment, with its box open and a way back to the patient. */
export function calendarFocusRoute(appointmentId: string, start: string, patientCode: string): string {
  const q = new URLSearchParams({
    [CALENDAR_FOCUS.appointment]: appointmentId,
    [CALENDAR_FOCUS.at]: start,
    [CALENDAR_FOCUS.patient]: patientCode,
  });
  return `${APP_ROUTES.calendar}?${q}`;
}

/** The calendar, on the week of this appointment, with its box open and a way back to the course. */
export function calendarFocusFromCourse(appointmentId: string, start: string, courseId: string): string {
  const q = new URLSearchParams({
    [CALENDAR_FOCUS.appointment]: appointmentId,
    [CALENDAR_FOCUS.at]: start,
    [CALENDAR_FOCUS.course]: courseId,
  });
  return `${APP_ROUTES.calendar}?${q}`;
}
