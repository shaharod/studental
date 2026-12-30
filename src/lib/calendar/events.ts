/**
 * Turns calendar data from the server into what FullCalendar draws. Two screens:
 *
 *  "schedule" (the everyday calendar): only what I can act on.
 *     - Green background where a partner and I are both really open, named in small letters
 *       ("Lexie · Owen"): a patient can come with us. (With no partner: green where I'm open.)
 *     - Pale grey ("Just Mine", off by default) where only I am open: no partner shares it.
 *     - My appointments on top: filled = my patient ("with Lexie"), outlined = I'm assisting ("Assisting Lexie").
 *     The Show panel (`show`) hides a partner's green, Just Mine, and appointments by partner.
 *  "free" (editing my open slots):
 *     - The same colors underneath (green = both open, pale grey = only me), always all of them.
 *     - My open slots as see-through blocks on top that can be tapped, dragged and resized. My appointments
 *       inside a block show there as small labels.
 *     - Partners' open time as dashed outlines, where I'm not open yet: tap one to match it.
 *     - My appointments faded in the background, for reference.
 *
 * A block never shows the patient (name or code): only the procedure and who's with me.
 */
import { waitingTitle } from "@/lib/booking/messages";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import { freeSegments, subtractBusy, type FreeSegment, type Span } from "./free-time";
import type { Appointment, CalendarData, Person, Role, ShowChoice } from "./types";
import { visibilityLabel, visibleToPartner, type VisibleTo } from "./visibility";

/** Texts when no language is passed. */
const ENGLISH = getMessages("en", null);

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
    subtitleName?: string;
    /** On my free-time blocks (free screen): the block's own times and who sees it, to change or remove it. */
    freeBlock?: FreeBlock;
    /** On my open slots: "Visible to: Everyone", "Visible to: Lexie", "Visible to: Only me" (none without partners). */
    visibility?: string;
    /** On my free-time blocks: my appointments inside, placed as parts of the block's height (0–1). */
    booked?: Booked[];
    /** On my partner's free time (free screen): tap to match it. */
    match?: true;
    /** A waiting booking request (M2-F): the screen adds the patient's name from this device. */
    waiting?: { procedure: string | null; patientId: string | null; patientCode: string | null };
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

/** When one person is really free (marked open and not booked). */
function reallyFree(userId: string, data: CalendarData): Span[] {
  return subtractBusy(freeOf(userId, data), busyOf(userId, data.appointments));
}

/**
 * A piece of time and who is open then:
 *   "both"    = I and these partners are open together (each slot visible to the other): a patient can come;
 *   "mine"    = only I am open (no partner shares it);
 *   "partner" = these partners are open, I'm not.
 * With no partners at all, my open time is "mine" and that is where a patient can come.
 */
export type Segment = FreeSegment & { partners: string[] };

const inside = (list: Span[], t: number) => list.some((s) => s.start <= t && t < s.end);

/** Who is open when, cut into pieces (neighbours with the same people are joined). */
export function segmentsOf(data: CalendarData): Segment[] {
  const mine = reallyFree(data.me.id, data);
  const others = data.partners.map((p) => ({ id: p.id, free: reallyFree(p.id, data), hidden: hiddenFrom(p.id, data) }));
  if (others.length === 0) return freeSegments({ free: mine, busy: [] }, null).map((s) => ({ ...s, partners: [] }));

  const edges = [mine, ...others.flatMap((o) => [o.free, o.hidden])].flat().flatMap((s) => [s.start, s.end]);
  const cuts = [...new Set(edges)].sort((a, b) => a - b);
  const out: Segment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [start, end] = [cuts[i], cuts[i + 1]];
    const meOpen = inside(mine, start);
    const open = others.filter((o) => inside(o.free, start));
    const shared = meOpen ? open.filter((o) => !inside(o.hidden, start)) : [];
    const piece: Omit<Segment, "start" | "end"> | null =
      shared.length > 0
        ? { kind: "both", partners: shared.map((o) => o.id) }
        : meOpen
          ? { kind: "mine", partners: [] }
          : open.length > 0
            ? { kind: "partner", partners: open.map((o) => o.id) }
            : null;
    if (!piece) continue;
    const last = out[out.length - 1];
    if (last && last.end === start && last.kind === piece.kind && last.partners.join() === piece.partners.join()) last.end = end;
    else out.push({ start, end, ...piece });
  }
  return out;
}

/** Where a patient can come: open with a partner, or (with no partners) my own open time. */
export function bookableKind(data: CalendarData): FreeSegment["kind"] {
  return data.partners.length > 0 ? "both" : "mine";
}

/** First names, joined: "Lexie", "Lexie and Owen", "Lexie, Owen and Arizona". */
export function joinNames(names: string[], t: Messages = ENGLISH): string {
  return t.common.joinNames(names);
}

const nameIn = (data: CalendarData, id: string) => data.partners.find((p) => p.id === id)?.name ?? "";

/** The everyday screen's Show choice when nothing is set: everything but "Just Mine". */
export const DEFAULT_SHOW: ShowChoice = { hiddenShared: [], showJustMine: false, hiddenWith: [], hideSolo: false };
const SHOW_ALL: ShowChoice = { ...DEFAULT_SHOW, showJustMine: true };

/**
 * The colors under the calendar: green where a patient can come, pale grey where only I'm open.
 * The everyday screen follows the Show choice and names who is open in green ("Lexie · Owen");
 * the free-time screen always shows both colors, without names.
 */
function freeColors(data: CalendarData, show: ShowChoice, named: boolean): CalendarEvent[] {
  const bookable = bookableKind(data);
  type Piece = { start: number; end: number; green: boolean; who: string[] };
  const pieces = segmentsOf(data).flatMap((s): Piece[] => {
    if (s.kind === bookable) {
      const who = s.partners.filter((id) => !show.hiddenShared.includes(id));
      if (s.partners.length > 0 && who.length === 0) return [];
      return [{ start: s.start, end: s.end, green: true, who }];
    }
    if (s.kind === "mine" && show.showJustMine && data.partners.length > 0) return [{ start: s.start, end: s.end, green: false, who: [] }];
    return [];
  });
  // One green block where several partners share the time (and where a hidden partner's part dropped out),
  // naming everyone open in it.
  const joined: Piece[] = [];
  for (const p of pieces) {
    const last = joined[joined.length - 1];
    if (last && last.end === p.start && last.green === p.green) {
      last.end = p.end;
      last.who = [...new Set([...last.who, ...p.who])];
    } else joined.push({ ...p });
  }
  const order = data.partners.map((p) => p.id);
  return joined.map((p) => {
    const names = [...p.who].sort((x, y) => order.indexOf(x) - order.indexOf(y)).map((id) => nameIn(data, id));
    return {
      start: iso(p.start),
      end: iso(p.end),
      display: "background" as const,
      ...(named && p.green && names.length > 0 ? { title: names.join(" · ") } : {}),
      classNames: [p.green ? "sd-bookable" : "sd-only-me"],
    };
  });
}

/**
 * When partners are really free (marked open, not booked), for the green while marking a time on
 * the free-time screen. visibleTo: only partners who would see the slot count. Empty with no partner.
 */
export function partnerFreeOf(data: CalendarData, visibleTo: VisibleTo = null): Span[] {
  return data.partners
    .filter((p) => visibleToPartner(visibleTo, p.id))
    .flatMap((p) => reallyFree(p.id, data))
    .sort((a, b) => a.start - b.start);
}

/** Partners' open time that I could match (they're open, I'm not yet), with who it is. */
export function matchableOf(data: CalendarData): Segment[] {
  return segmentsOf(data).filter((s) => s.kind === "partner");
}

/** "Lexie is open", "Lexie and Owen are open". */
export function openLabel(data: CalendarData, ids: string[], t: Messages = ENGLISH): string {
  return t.calendar.isOpen(joinNames(ids.map((id) => nameIn(data, id)), t), ids.length > 1);
}

/** Does the Show choice keep this appointment of mine on the everyday screen? */
export function appointmentShown(a: Appointment, meId: string, partnerIds: string[], show: ShowChoice): boolean {
  const others = a.participants.filter((p) => p.userId !== meId).map((p) => p.userId);
  if (others.length === 0) return !show.hideSolo;
  // A former partner's (past) appointments have no box: they always show.
  return !others.some((id) => partnerIds.includes(id) && show.hiddenWith.includes(id));
}

export function myRole(a: Appointment, meId: string): Role | null {
  return a.participants.find((p) => p.userId === meId)?.role ?? null;
}

/** Shown for appointments booked before titles existed (English; screens use `t.calendar.noTitle`). */
export const NO_TITLE = ENGLISH.calendar.noTitle;

/**
 * What to write on an appointment block (my point of view): the procedure (title), and below it
 * who is with me: "with Lexie" (I'm the main), "Assisting Lexie" (Lexie is the main), "No partner"
 * when I'm alone (user, 2026-12-14). Never the patient.
 */
export function appointmentLabel(a: Appointment, people: Person[], meId?: string, t: Messages = ENGLISH) {
  const T = t.calendar;
  const title = a.title ?? (a.kind === "personal" ? T.personal : T.noTitle);
  const nameOf = (id: string) => people.find((x) => x.id === id)?.name ?? "?";
  const other = meId ? a.participants.find((p) => p.userId !== meId) : undefined;
  const subtitle = !meId
    ? undefined
    : !other
      ? T.noPartner
      : other.role === "main"
        ? T.assistingName(nameOf(other.userId))
        : T.withName(nameOf(other.userId));
  // The same line without "with" / "Assisting" (narrow phone week columns, if calendar.phoneWeekNameOnly).
  const subtitleName = !meId ? undefined : !other ? T.noPartner : nameOf(other.userId);
  return { title, subtitle, subtitleName };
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
function bookedInside(block: { start: string; end: string }, appointments: Appointment[], people: Person[], t: Messages): Booked[] {
  const parts = (a: Appointment) => partsInside(ms(block.start), ms(block.end), [{ start: ms(a.start), end: ms(a.end) }]);
  return appointments
    .filter((a) => parts(a).length > 0)
    .map((a) => ({ title: appointmentLabel(a, people, undefined, t).title, ...parts(a)[0] }));
}

export function buildEvents(
  data: CalendarData,
  screen: Screen = "schedule",
  /** Everyday screen: the Show panel's choice (the free-time screen always shows everything). */
  show: ShowChoice = DEFAULT_SHOW,
  /** The user's texts (`useT()`); English when left out. */
  t: Messages = ENGLISH,
): CalendarEvent[] {
  const meId = data.me.id;
  const people = [data.me, ...data.partners, ...(data.others ?? [])];

  // Only appointments I'm in are drawn. A partner's own appointments are never shown (user, 2026-12-13):
  // that time simply isn't their open time (it's counted as busy).
  const mine = data.appointments.filter((a) => myRole(a, meId) !== null);

  if (screen === "free") {
    const myBlocks: CalendarEvent[] = data.availability
      .filter((b) => b.userId === meId)
      .map((b) => ({
        id: `free:${b.start}`,
        start: b.start,
        end: b.end,
        title: t.calendar.open,
        classNames: ["sd-free-block"],
        editable: true,
        extendedProps: {
          freeBlock: { start: b.start, end: b.end, visibleTo: b.visibleTo ?? null },
          visibility: visibilityLabel(b.visibleTo, data.partners, t.calendar) ?? undefined,
          booked: bookedInside(b, mine, people, t),
        },
      }));
    const toMatch: CalendarEvent[] = matchableOf(data).map((s) => ({
      start: iso(s.start),
      end: iso(s.end),
      display: "background",
      title: openLabel(data, s.partners, t),
      classNames: ["sd-free-match"],
      extendedProps: { match: true },
    }));
    const faded: CalendarEvent[] = mine.map((a) => ({
      start: a.start,
      end: a.end,
      display: "background",
      title: appointmentLabel(a, people, undefined, t).title,
      classNames: ["sd-appt-faded"],
    }));
    return [...faded, ...freeColors(data, SHOW_ALL, false), ...toMatch, ...myBlocks];
  }

  const partnerIds = data.partners.map((p) => p.id);
  const shown = mine.filter((a) => appointmentShown(a, meId, partnerIds, show));
  const appointments: CalendarEvent[] = shown.map((a) => {
    const { title, subtitle, subtitleName } = appointmentLabel(a, people, meId, t);
    const style = a.kind === "personal" ? "personal" : myRole(a, meId)!;
    if (a.status === "requested") {
      // Dashed, not movable until approved: "Waiting · Filling · Lexie".
      return {
        id: a.id,
        start: a.start,
        end: a.end,
        title: waitingTitle(a.title, a.patientCode, t.booking),
        classNames: ["sd-appt", `sd-appt-${style}`, "sd-appt-waiting"],
        editable: false,
        extendedProps: {
          appointmentId: a.id,
          subtitle,
          subtitleName,
          waiting: { procedure: a.title, patientId: a.patientId, patientCode: a.patientCode },
        },
      };
    }
    return {
      id: a.id,
      start: a.start,
      end: a.end,
      title,
      classNames: ["sd-appt", `sd-appt-${style}`],
      editable: a.ownerUserId === meId, // only the owner (main) may move or resize it
      extendedProps: { appointmentId: a.id, subtitle, subtitleName },
    };
  });

  return [...freeColors(data, show, true), ...appointments];
}
