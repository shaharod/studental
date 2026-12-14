/**
 * Turns calendar data from the server into what FullCalendar draws. Two screens:
 *
 *  "schedule" (the everyday calendar): only what I can act on.
 *     - Green background where my partner and I are both really free: a patient can come with both of us.
 *       (With no partner: green where I'm free.)
 *     - Pale grey where only I am free (my partner isn't): no patient can come, but I can see my own time.
 *     Each of the two can be hidden on this screen (`show`; the checkboxes in the key).
 *     - My appointments on top: filled = my patient (I'm the main), outlined = I'm assisting.
 *  "free" (editing my free time):
 *     - The same colors underneath (green = both free, pale grey = only me).
 *     - My free time as see-through blocks on top that can be tapped, dragged and resized. My appointments
 *       inside a block show there as small labels.
 *     - My partner's free time as dashed outlines, where I'm not free yet: tap one to match it.
 *     - My appointments faded in the background, for reference.
 *
 * A block never shows the patient (name or code): only the procedure, and in day view who's in it.
 */
import { freeSegments, subtractBusy, type FreeSegment, type Span } from "./free-time";
import type { Appointment, CalendarData, Person, Role } from "./types";
import { visibilityLabel, visibleToPartner, type VisibleTo } from "./visibility";

export type Screen = "schedule" | "free";

export type CalendarEvent = {
  id?: string;
  start: string;
  end: string;
  title?: string;
  display?: "background";
  classNames: string[];
  editable?: boolean;
  extendedProps?: {
    appointmentId?: string;
    subtitle?: string;
    /** On my free-time blocks (free screen): the block's own times and who sees it, to change or remove it. */
    freeBlock?: FreeBlock;
    /** On my free-time blocks not visible to all my partners: "Only Lexie", "Only me". */
    visibility?: string;
    /** On my free-time blocks: my appointments inside, placed as parts of the block's height (0–1). */
    booked?: Booked[];
    /** On my partner's free time (free screen): tap to match it. */
    match?: true;
  };
};

/** One of my open slots as the free screen knows it: its times and who sees it. */
export type FreeBlock = { start: string; end: string; visibleTo: VisibleTo };

/** An appointment drawn inside a free-time block: its procedure, where it starts and how tall it is (0–1). */
export type Booked = { title: string; top: number; height: number };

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

/** My open slots that this partner may NOT see ("visible to" leaves them out). */
function hiddenFrom(partnerId: string, data: CalendarData): Span[] {
  return data.availability
    .filter((b) => b.userId === data.me.id && !visibleToPartner(b.visibleTo, partnerId))
    .map((b) => ({ start: ms(b.start), end: ms(b.end) }));
}

/**
 * Who is really free when (marked free and not booked): "mine", "partner" or "both".
 * A slot of mine hidden from my partner is never "both": there it counts as only mine.
 */
export function segmentsOf(data: CalendarData): FreeSegment[] {
  return freeSegments(
    { free: freeOf(data.me.id, data), busy: busyOf(data.me.id, data.appointments) },
    data.partner
      ? {
          free: freeOf(data.partner.id, data),
          busy: [...busyOf(data.partner.id, data.appointments), ...hiddenFrom(data.partner.id, data)],
        }
      : null,
  );
}

/** Which free-time colors the everyday screen shows (the key's checkboxes). */
export type ShowFree = { both: boolean; onlyMe: boolean };
const SHOW_ALL: ShowFree = { both: true, onlyMe: true };

/**
 * The colors under the calendar, the same on both screens: green where a patient can come
 * (both of us free, or me free with no partner), pale grey where only I'm free.
 */
function freeColors(data: CalendarData, show: ShowFree = SHOW_ALL): CalendarEvent[] {
  const bookable = bookableKind(data);
  return segmentsOf(data)
    .filter((s) => (s.kind === bookable ? show.both : show.onlyMe && data.partner && s.kind === "mine"))
    .map((s) => ({
      start: iso(s.start),
      end: iso(s.end),
      display: "background" as const,
      classNames: [s.kind === bookable ? "sd-bookable" : "sd-only-me"],
    }));
}

/** Where a patient can come: both of us free, or (with no partner) me free. */
export function bookableKind(data: CalendarData): FreeSegment["kind"] {
  return data.partner ? "both" : "mine";
}

/** When my partner is really free (marked free and not booked). Empty with no partner. */
export function partnerFreeOf(data: CalendarData): Span[] {
  return data.partner ? subtractBusy(freeOf(data.partner.id, data), busyOf(data.partner.id, data.appointments)) : [];
}

/** Where my partner is open together with me, in my slots they may see (green on the free screen). */
export function sharedWithPartnerOf(data: CalendarData): Span[] {
  return data.partner ? subtractBusy(partnerFreeOf(data), hiddenFrom(data.partner.id, data)) : [];
}

/**
 * My partner's free time that I could match: they're really free, and I haven't marked it yet.
 * Empty with no partner.
 */
export function matchableOf(data: CalendarData): Span[] {
  return subtractBusy(partnerFreeOf(data), freeOf(data.me.id, data));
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
 */
export function appointmentLabel(a: Appointment, people: Person[]) {
  const title = a.title ?? (a.kind === "personal" ? "Personal" : NO_TITLE);
  const nameOf = (id: string) => {
    const p = people.find((x) => x.id === id);
    return p ? p.fullName || p.name : "?";
  };
  const subtitle = [...a.participants]
    .sort((x, y) => (x.role === "main" ? -1 : y.role === "main" ? 1 : 0))
    .map((p) => initials(nameOf(p.userId)))
    .join(" + ");
  return { title, subtitle };
}

/** A part of a block: where it starts and how tall it is, as parts of the block's height (0–1). */
export type Part = { top: number; height: number };

/** The parts of the block start–end (ms) that the spans cover, cut at the block's edges. */
export function partsInside(start: number, end: number, spans: Span[]): Part[] {
  const length = end - start;
  if (length <= 0) return [];
  return spans
    .filter((x) => x.start < end && start < x.end)
    .map((x) => {
      const from = Math.max(x.start, start);
      const to = Math.min(x.end, end);
      return { top: (from - start) / length, height: (to - from) / length };
    });
}

/** My appointments that fall inside a free-time block, placed relative to it (cut at its edges). */
function bookedInside(block: { start: string; end: string }, appointments: Appointment[], people: Person[]): Booked[] {
  const parts = (a: Appointment) => partsInside(ms(block.start), ms(block.end), [{ start: ms(a.start), end: ms(a.end) }]);
  return appointments
    .filter((a) => parts(a).length > 0)
    .map((a) => ({ title: appointmentLabel(a, people).title, ...parts(a)[0] }));
}

export function buildEvents(
  data: CalendarData,
  screen: Screen = "schedule",
  /** Everyday screen: which free-time colors to show (the free-time screen always shows both). */
  show: ShowFree = SHOW_ALL,
): CalendarEvent[] {
  const meId = data.me.id;
  const people = [data.me, ...(data.partner ? [data.partner] : []), ...(data.others ?? [])];

  // Only appointments I'm in are drawn. My partner's solo appointments are hidden completely:
  // that time simply isn't their free time (it's counted as busy).
  // OPEN QUESTION (ask the user, who checks with the friend who requested the app): hide them, or show "<partner> is busy"?
  const mine = data.appointments.filter((a) => myRole(a, meId) !== null);

  if (screen === "free") {
    const myBlocks: CalendarEvent[] = data.availability
      .filter((b) => b.userId === meId)
      .map((b) => ({
        id: `free:${b.start}`,
        start: b.start,
        end: b.end,
        title: "Open",
        classNames: ["sd-free-block"],
        editable: true,
        extendedProps: {
          freeBlock: { start: b.start, end: b.end, visibleTo: b.visibleTo ?? null },
          visibility: visibilityLabel(b.visibleTo, data.partners) ?? undefined,
          booked: bookedInside(b, mine, people),
        },
      }));
    const toMatch: CalendarEvent[] = matchableOf(data).map((s) => ({
      start: iso(s.start),
      end: iso(s.end),
      display: "background",
      title: `${data.partner!.name} is open`,
      classNames: ["sd-free-match"],
      extendedProps: { match: true },
    }));
    const faded: CalendarEvent[] = mine.map((a) => ({
      start: a.start,
      end: a.end,
      display: "background",
      title: appointmentLabel(a, people).title,
      classNames: ["sd-appt-faded"],
    }));
    return [...faded, ...freeColors(data), ...toMatch, ...myBlocks];
  }


  const appointments: CalendarEvent[] = mine.map((a) => {
    const { title, subtitle } = appointmentLabel(a, people);
    const style = a.kind === "personal" ? "personal" : myRole(a, meId)!;
    return {
      id: a.id,
      start: a.start,
      end: a.end,
      title,
      classNames: ["sd-appt", `sd-appt-${style}`],
      editable: a.ownerUserId === meId, // only the owner (main) may move or resize it
      extendedProps: { appointmentId: a.id, subtitle },
    };
  });

  return [...freeColors(data, show), ...appointments];
}
