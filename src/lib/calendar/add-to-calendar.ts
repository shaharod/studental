/**
 * "Add to Calendar" on an appointment: a one-time copy into the user's own calendar app.
 *  - Android: Google Calendar's "new event" page, filled in (opens the Google Calendar app or site).
 *  - Everything else (iPhone, iPad, Mac, Windows): a calendar file (.ics) made in the browser;
 *    Apple Calendar offers to add it and lets the user pick the account.
 * Nothing goes through our server. The copy doesn't follow later moves.
 *
 * PRIVACY: the event holds the procedure and the patient code ONLY. Never a name or phone
 * (procedure titles are already checked for patient names when they're typed).
 */
import { buildIcs, downloadIcs, icsFileName } from "@/lib/booking/ics";
import type { Messages } from "@/lib/i18n/messages";
import { en as calendarEn } from "@/lib/i18n/messages/calendar";

/** The title words; pass `t.calendar` for the user's language (English when left out). */
type Words = Pick<Messages["calendar"], "eventTitle">;

export type AddToCalendarSettings = { googleUrl: string; uidDomain: string; fileUrlKeepMs: number; timeZone: string };

/** What goes into the user's calendar. Built only from these fields, so nothing else can leak in. */
export type CalendarCopy = {
  appointmentId: string;
  /** The procedure as shown in the app (the appointment's title, or the app's label for it). */
  procedure: string;
  patientCode: string | null;
  /** ISO times with offset. */
  start: string;
  end: string;
};

/** "Composite filling · K7Q2M" */
export function eventTitle(c: CalendarCopy, T: Words = calendarEn): string {
  return T.eventTitle(c.procedure.trim(), c.patientCode);
}

/** The .ics text. Same appointment = same UID, so adding it again updates the event. */
export function appointmentIcs(c: CalendarCopy, s: AddToCalendarSettings, now: Date, T: Words = calendarEn): string {
  return buildIcs({
    start: c.start,
    end: c.end,
    title: eventTitle(c, T),
    location: null,
    description: null,
    now,
    uid: `${c.appointmentId}@${s.uidDomain}`,
    // Seconds since 1970: each copy counts as newer than the last, so a moved appointment updates.
    sequence: Math.floor(now.getTime() / 1000),
  });
}

/** Google Calendar's "new event" address, filled in (times in UTC, shown in the app's zone). */
export function googleCalendarUrl(c: CalendarCopy, s: AddToCalendarSettings, T: Words = calendarEn): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: eventTitle(c, T),
    dates: `${utcStamp(c.start)}/${utcStamp(c.end)}`,
    ctz: s.timeZone,
  });
  return `${s.googleUrl}?${params.toString()}`;
}

/** Android gets the Google link; every other device the file. */
export function isAndroid(userAgent: string): boolean {
  return /\bAndroid\b/i.test(userAgent);
}

/** Does it (browser only): opens Google Calendar on Android, otherwise saves the .ics file. */
export function addToCalendar(c: CalendarCopy, s: AddToCalendarSettings, T: Words = calendarEn): void {
  if (isAndroid(navigator.userAgent)) {
    window.open(googleCalendarUrl(c, s, T), "_blank", "noopener");
    return;
  }
  downloadIcs(appointmentIcs(c, s, new Date(), T), icsFileName(c.start, s.timeZone), s.fileUrlKeepMs);
}

/** "20261220T060000Z" */
function utcStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`invalid time: ${iso}`);
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
