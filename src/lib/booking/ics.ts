/**
 * "Add to My Calendar" on the patient's booking page: a calendar file (.ics, the iCalendar
 * format every calendar app opens), built in the patient's browser. Nothing is sent anywhere.
 *
 * PRIVACY: it holds only what the page already shows (the owner's name, the time, the address,
 * the note); never a procedure, patient name, phone or code.
 */
import { DateTime } from "luxon";

export type IcsEvent = {
  /** ISO times with offset, e.g. "2026-12-20T08:00:00+02:00". */
  start: string;
  end: string;
  title: string;
  location: string | null;
  description: string | null;
  /** When the file is made (DTSTAMP). Passed in so tests are repeatable. */
  now: Date;
  /** The event's id (UID). Missing = made from the times (the booking page). */
  uid?: string;
  /** Higher = newer version of the same UID (calendars other than Apple's need it to update). */
  sequence?: number;
};

/** The file's text. Lines end with CRLF and are folded at 75 bytes, as the format requires. */
export function buildIcs(e: IcsEvent): string {
  const start = utc(e.start);
  const end = utc(e.end);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Studental//Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    // Same appointment = same id, so opening the file twice updates the event instead of doubling it.
    `UID:${e.uid ?? `${start}-${end}@studental`}`,
    ...(e.sequence !== undefined ? [`SEQUENCE:${e.sequence}`] : []),
    `DTSTAMP:${utc(DateTime.fromJSDate(e.now).toISO()!)}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeText(e.title)}`,
    ...(e.location ? [`LOCATION:${escapeText(e.location)}`] : []),
    ...(e.description ? [`DESCRIPTION:${escapeText(e.description)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Saves the file on this device (iPhone/Mac: Calendar offers to add it). Browser only. */
export function downloadIcs(ics: string, fileName: string, keepUrlMs: number): void {
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), keepUrlMs);
}

/** A file name for the download: "appointment-2026-12-20.ics" (date in the given zone). */
export function icsFileName(start: string, timeZone: string): string {
  return `appointment-${DateTime.fromISO(start, { zone: timeZone }).toISODate()}.ics`;
}

/** "20261220T060000Z" */
function utc(iso: string): string {
  const dt = DateTime.fromISO(iso, { setZone: true });
  if (!dt.isValid) throw new Error(`invalid time: ${iso}`);
  return dt.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
}

/** Text values: backslash, semicolon and comma get a backslash; new lines become "\n". */
export function escapeText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Lines longer than 75 bytes continue on the next line, which starts with a space.
 *  Cuts only between characters (never inside a Hebrew letter's bytes). */
export function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    // The first line may hold 75 bytes; continuation lines 74 plus their leading space.
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}
