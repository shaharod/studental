"use client";
/**
 * The calendar screen (day / week), drawn by FullCalendar. Two screens:
 *
 *  Everyday calendar ("schedule"): only what I can act on.
 *    - Both open (the palette's color): a partner and I are both open, with their names in small letters ("Lexie · Owen") ->
 *      tap there to book a patient with them.
 *    - Very pale grey ("Just Mine", off by default): only I'm open.
 *    - My appointments: filled = my patient ("with Lexie" below), outlined = I assist ("Assisting Lexie").
 *      Tap to open, drag to move (owner only).
 *    - The filter (show-panel.tsx) picks which partners' both-open times and appointments show; saved to my account.
 *    - Tapping a time that isn't green asks first: book without a partner (only I'm open),
 *      book with a partner (only they're open: marks that time open for me). Neither: add an open slot first.
 *  Editing my free time ("free", opened from the + menu, closed with Done):
 *    - The same colors as the everyday calendar (green = both free, pale grey = only me).
 *    - My free time as see-through blocks on top: tap to change or remove, drag to move, drag the bottom edge to resize.
 *    - My partners' open time dashed, where I'm not open yet: tap to match it ("I'm open then too").
 *    - Tap anywhere else (or +) to add free time.
 *    - My appointments inside my free time show as small labels in the block.
 *
 * Slide sideways (finger or touchpad) for the next / previous week or day, like Apple Calendar:
 * three weeks are drawn side by side and the box scrolls between them (use-strip-paging.ts), so
 * the next week is already there while it slides. The hours column, the month in the corner and
 * the "now" line stay put (strip-overlay.tsx); "now" shows on every week.
 * Opened from a patient's page ("Show in Calendar"): starts on that appointment's week with its box
 * open, and the box has "‹ Back to patient".
 * On a phone: hold, then drag an appointment. The data is reloaded every refreshSec to show the partner's changes.
 */
import { useT } from "@/lib/i18n/client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import FullCalendar from "@fullcalendar/react";
import { useRouter } from "next/navigation";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin, { type DateClickArg, type EventResizeDoneArg } from "@fullcalendar/interaction";
import luxonPlugin from "@fullcalendar/luxon3";
import enGbLocale from "@fullcalendar/core/locales/en-gb";
import heLocale from "@fullcalendar/core/locales/he";
import type {
  DateSelectArg,
  DatesSetArg,
  DayHeaderContentArg,
  EventClickArg,
  EventContentArg,
  EventDropArg,
} from "@fullcalendar/core";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { useConnection } from "@/components/offline/connection";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { Button } from "@/components/ui/dialog";
import { buttonClass, IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { MenuButton, MenuItem } from "@/components/ui/menu";
import { useHeaderTitle } from "@/components/nav/header-title";
import { Segmented } from "@/components/ui/segmented";
import { APP_ROUTES, courseRoute, patientRoute } from "@/lib/app-routes";
import {
  bookableKind,
  buildEvents,
  joinNames,
  matchableOf,
  partnerFreeOf,
  partsInside,
  segmentsOf,
  type Screen,
} from "@/lib/calendar/events";
import { shiftDays } from "@/lib/calendar/copy-week";
import { pickFreeBlock, type Span } from "@/lib/calendar/free-time";
import { mergeCalendarData, sliceCalendarData } from "@/lib/calendar/merge";
import type { Booked, FreeBlock } from "@/lib/calendar/events";
import { addMinutes, fromLocalParts, nextGridTime, toLocalParts } from "@/lib/calendar/time";
import type { Appointment, CalendarData, CalendarSettings, Person, ShowChoice } from "@/lib/calendar/types";
import type { VisibleTo } from "@/lib/calendar/visibility";
import { fetchCalendar, fetchCalendarAround, moveAppointment, saveCalendarShow } from "@/server/calendar/actions";
import { waitingTitle } from "@/lib/booking/messages";
import { AppointmentDialog } from "./appointment-dialog";
import { AppointmentMessage } from "@/components/booking/appointment-message";
import { BookingDialog, type BookedVisit } from "./booking-dialog";
import { TemplatesDialog } from "@/components/schedule/template-list";
import { CutLine } from "./cut-line";
import { StripOverlay } from "./strip-overlay";
import { useLocale } from "@/lib/i18n/client";
import { dirOf } from "@/lib/i18n/negotiate";
import { useStripPaging } from "./use-strip-paging";
import { changeFreeTime } from "./free-time-change";
import { FreeTimeDialog } from "./free-time-dialog";
import { InfoDialog } from "./info-dialog";
import { loadWeek, loadWeeksAround, weekRange } from "./offline-weeks";
import { NotFreeDialog, type NotFreeSituation } from "./not-free-dialog";
import { useOutbox } from "@/components/offline/outbox";
import type { BookingRequest } from "@/lib/booking/types";
import { withWaitingDecisions } from "@/lib/booking/waiting";
import { OUTBOX_SENT_EVENT } from "@/lib/offline/types";
import { ShowPanel } from "./show-panel";

type Open =
  | { type: "book"; start: string; end: string; withPartner?: boolean; partnerId?: string }
  | { type: "free"; mode: "add" | "match" | "edit"; start: string; end: string; visibleTo?: VisibleTo; whose?: string }
  | { type: "notFree"; situation: NotFreeSituation; start: string; end: string; partnerIds: string[] }
  | { type: "info"; title: string; message: string }
  | { type: "appointment"; id: string }
  | { type: "templates" }
  | null;
type Toast = { kind: "ok" | "error"; text: string; booked?: BookedVisit } | null;
/** Three weeks (or days) side by side; the middle one is shown (use-strip-paging.ts). */
type ViewType = "stripDay" | "stripWeek";
const daysOf = (view: ViewType) => (view === "stripDay" ? 1 : 7);

const iso = (t: number) => new Date(t).toISOString();
/** A cache key for some dates: the same dates written with or without milliseconds give the same key. */
const keyOf = (r: { start: string; end: string }) => `${Date.parse(r.start)}|${Date.parse(r.end)}`;
type Loaded = Map<string, { data: CalendarData; at: number; start: string; end: string }>;
/** What's loaded for some dates: exactly those, or cut out of longer ones (a day of a loaded week). */
function loadedFor(cache: Loaded, r: { start: string; end: string }): CalendarData | undefined {
  const exact = cache.get(keyOf(r));
  if (exact) return exact.data;
  for (const entry of cache.values()) {
    const part = sliceCalendarData(entry, r);
    if (part) return part;
  }
  return undefined;
}
/** The dates just before and just after some dates (as long as they are: a week or a day). */
function aroundOf(r: { start: string; end: string }, timeZone: string) {
  const days = Math.round((Date.parse(r.end) - Date.parse(r.start)) / 86_400_000); // 7 or 1
  const shift = (step: number) => ({ start: shiftDays(r.start, timeZone, step), end: shiftDays(r.end, timeZone, step) });
  return { before: shift(-days), after: shift(days) };
}
/**
 * These dates were loaded less than freshSec ago: no need to ask the server again. Whole weeks are
 * loaded (and saved on the device for offline), so this looks at the week they're in.
 */
const isFresh = (cache: Loaded, r: { start: string; end: string }, freshSec: number, timeZone: string, weekStart: number) => {
  const c = cache.get(keyOf(weekRange(r.start, timeZone, weekStart)));
  return !!c && Date.now() - c.at < freshSec * 1000;
};

/** An appointment to open right away (from a patient's page). */
/** Open one appointment; its box gets a way back to where it came from (a patient's or a course's page). */
export type CalendarFocus = { appointmentId: string; at: string; patientCode?: string; courseId?: string };

export function CalendarView({
  settings,
  userId,
  focus,
  initialShow,
  initialData,
  requests,
}: {
  settings: CalendarSettings;
  userId: string;
  focus: CalendarFocus | null;
  /** The Show panel's choice, saved to my account. */
  initialShow: ShowChoice;
  /** The dates the calendar opens on, loaded with the page (null if that failed: then it loads them itself). */
  initialData: { start: string; end: string; data: CalendarData; loadedAt: number } | null;
  /** Booking requests waiting for me, loaded with the page (O2: an offline Approve / Decline builds the reply from them). */
  requests?: BookingRequest[];
}) {
  const t = useT();
  const T = t.calendar;
  const local = useLocalPatients(settings, userId);
  const router = useRouter();
  // Offline (O1): weeks come from the device copy; nothing that needs the server can be tapped.
  const { online, reportCopy } = useConnection();
  const { guard } = useNeedsInternet();
  /** Offline, and the week shown was never saved on this device. */
  const [notSaved, setNotSaved] = useState(false);
  /** "‹ Back to patient / course" in the appointment box, when it was opened from that page. */
  const [backTo, setBackTo] = useState<{ href: string; label: string } | null>(null);
  /** The focus was handled (opened, or said it's gone): don't do it again. */
  const focusDone = useRef(false);
  const [screen, setScreen] = useState<Screen>("schedule");
  const [loadedData, setData] = useState<CalendarData | null>(null);
  // O2: answers to booking requests waiting on this device show already (approved = an appointment, declined = gone).
  const { waiting } = useOutbox();
  const data = useMemo(() => loadedData && withWaitingDecisions(loadedData, waiting), [loadedData, waiting]);
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<Toast>(null);
  /** The appointment just booked whose message for the patient is open. */
  const [messaging, setMessaging] = useState<BookedVisit>();
  const range = useRef<{ start: string; end: string } | null>(null);
  const calendarRef = useRef<FullCalendar>(null);
  const api = () => calendarRef.current?.getApi();
  const gridRef = useRef<HTMLDivElement>(null);
  /** Calendar data already loaded, by dates (keyOf), with when it was loaded: the current dates and
   *  the ones before and after. Starts with the dates that came with the page. */
  const cache = useRef<Loaded>(null!);
  if (cache.current === null) {
    cache.current = new Map(
      initialData ? [[keyOf(initialData), { data: initialData.data, at: initialData.loadedAt, start: initialData.start, end: initialData.end }]] : [],
    );
  }

  // Week or day view, for our own Day | Week switch. (The month and year are the title of the top row.)
  /** Right-to-left in Hebrew: FullCalendar's direction, and later dates to the left when sliding. */
  const dir = dirOf(useLocale());
  const [viewType, setViewType] = useState<ViewType>("stripWeek");
  /** The first day shown (the middle of the three), for the month and year in the title. */
  const [shownStart, setShownStart] = useState<string | null>(null);
  const monthTitle = useMemo(() => {
    const at = new Date(shownStart ?? shiftDays(focus?.at ?? new Date().toISOString(), settings.timeZone, 0));
    const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(settings.formatLocale, { ...o, timeZone: settings.timeZone }).format(at);
    return { month: part({ month: "long" }), year: part({ year: "numeric" }) };
  }, [shownStart, focus?.at, settings.timeZone, settings.formatLocale]);
  useHeaderTitle(monthTitle.month, monthTitle.year); // phones: the title is in the header
  /** The box that scrolls (up/down for the hours, sideways between weeks), and what it holds. */
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  /** On phones the hours scroll in a box of their own (globals.css `.sd-strip-v`). */
  const vRef = useRef<HTMLDivElement>(null);
  /** Where the dates start: the period before the shown one (now, or the focused appointment). */
  const [initialDate] = useState(() => shiftDays(focus?.at ?? new Date().toISOString(), settings.timeZone, -7));

  // FullCalendar measures the screen, so draw it only in the browser (false while rendering on the server).
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);

  // The calendar shows the whole day. Only its hours scroll: the page above it (greeting, links,
  // toolbar) and the row of dates stay put. So the calendar gets exactly the height left on the
  // screen (again when the screen or anything above it changes size), and opens scrolled so
  // settings.openAt (or the hour of the appointment it was opened for) is at the top.
  const [gridHeight, setGridHeight] = useState<number>();
  const [openHour] = useState(() =>
    focus ? toLocalParts(focus.at, settings.timeZone).time.slice(0, 2) + ":00" : settings.openAt,
  );
  useEffect(() => {
    if (!mounted) return;
    const fit = () => {
      const grid = gridRef.current;
      if (!grid) return;
      const top = grid.getBoundingClientRect().top + window.scrollY;
      // Down to the bottom of the screen, under the phone's glass tab bar (`.sd-strip-inner` has room after the last hour).
      const h = Math.max(settings.minGridHeightPx, Math.floor(window.innerHeight - top));
      setGridHeight((old) => (old === h ? old : h));
    };
    const f = requestAnimationFrame(fit);
    const watch = new ResizeObserver(fit);
    watch.observe(document.body);
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(f);
      watch.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [mounted, settings.minGridHeightPx]);

  // The hours' scroll bar shows only while they move (globals.css: `.sd-scrolling`), like a Mac set
  // to "show scroll bars when scrolling", whatever the computer's own setting. A class on the box,
  // not React state, so scrolling never redraws the calendar.
  useEffect(() => {
    const grid = gridRef.current;
    if (!mounted || !grid) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Only scrolling I do (wheel, trackpad, finger, dragging the bar, keys), not the calendar's own
    // jump to the opening hour.
    let lastTouch = -Infinity;
    let lastTop = -1;
    const touched = (e: Event) => (lastTouch = e.timeStamp);
    const onScroll = (e: Event) => {
      // Up/down only: sliding between weeks shows no scroll bar.
      const top = (e.target as HTMLElement).scrollTop;
      if (top === lastTop) return;
      lastTop = top;
      if (e.timeStamp - lastTouch > settings.scrollbarHideMs) return;
      grid.classList.add("sd-scrolling");
      clearTimeout(timer);
      timer = setTimeout(() => grid.classList.remove("sd-scrolling"), settings.scrollbarHideMs);
    };
    const inputs = ["wheel", "touchstart", "touchmove", "pointerdown", "keydown"] as const;
    for (const t of inputs) grid.addEventListener(t, touched, { capture: true, passive: true });
    grid.addEventListener("scroll", onScroll, { capture: true, passive: true }); // a scroll inside the calendar
    return () => {
      for (const t of inputs) grid.removeEventListener(t, touched, { capture: true });
      grid.removeEventListener("scroll", onScroll, { capture: true });
      clearTimeout(timer);
    };
  }, [mounted, settings.scrollbarHideMs]);

  // Opened from a patient's page: once the appointment's dates are loaded, open its box. The web
  // address goes back to the plain calendar, so reloading the page doesn't open it again.
  const openFocus = useCallback(
    (loaded: CalendarData, shown: { start: string; end: string }) => {
      if (!focus || focusDone.current) return;
      const at = Date.parse(focus.at);
      if (!(at >= Date.parse(shown.start) && at < Date.parse(shown.end))) return; // other dates
      focusDone.current = true;
      router.replace(APP_ROUTES.calendar, { scroll: false });
      if (loaded.appointments.some((a) => a.id === focus.appointmentId)) {
        if (focus.courseId) setBackTo({ href: courseRoute(focus.courseId), label: T.backToCourse });
        else if (focus.patientCode) setBackTo({ href: patientRoute(focus.patientCode), label: T.backToPatient });
        setOpen({ type: "appointment", id: focus.appointmentId });
      } else {
        setToast({ kind: "error", text: T.appointmentGone });
      }
    },
    [focus, router, T],
  );

  /**
   * Loads the week of the dates shown, then (quietly, in one request, for swiping) the weeks of the
   * dates before and after unless they're fresh. `shownIsFresh`: the dates shown were just loaded,
   * so only look ahead. Whole weeks go through the device copy (offline-weeks.ts): when the server
   * can't be reached, the copy saved earlier shows (a day view reads its week).
   */
  const reload = useCallback(
    async (shownIsFresh?: boolean) => {
      const shown = range.current;
      if (!shown) return;
      const { timeZone, weekStart, freshSec } = settings;
      const weekOfRange = (r: { start: string; end: string }) => weekRange(r.start, timeZone, weekStart);
      const week = weekOfRange(shown);
      const { before, after } = aroundOf(shown, timeZone);
      // The dates shown, and the ones on either side (they're drawn too, for sliding), as one.
      const showAll = () => {
        if (range.current !== shown) return; // the dates changed meanwhile
        const c = cache.current;
        const all = mergeCalendarData(loadedFor(c, shown), loadedFor(c, before), loadedFor(c, after));
        if (all) setData(all);
      };
      // A week in: fresh (counts as just loaded) or a saved copy (never fresh; the bar shows its time).
      const keep = (w: { start: string; end: string }, r: { data: CalendarData; savedAt: number | null }) => {
        cache.current.set(keyOf(w), { data: r.data, at: r.savedAt === null ? Date.now() : 0, ...w });
        if (r.savedAt !== null) reportCopy(r.savedAt);
      };
      if (shownIsFresh !== true) {
        const r = await loadWeek(userId, week, timeZone, () => fetchCalendar(week.start, week.end));
        if (!r.ok) {
          if (!r.offline) return setToast({ kind: "error", text: r.error });
          // Offline and never saved: say so quietly (whatever was loaded with the page stays).
          if (range.current === shown) setNotSaved(!loadedFor(cache.current, shown));
          return;
        }
        keep(week, r);
        if (range.current === shown) setNotSaved(false);
        showAll();
        const part = loadedFor(cache.current, shown);
        if (part) openFocus(part, shown);
      }
      // Only after the dates shown are in: so a week switch never waits behind this.
      const need = [weekOfRange(before), weekOfRange(after)].filter(
        (w, i, all) =>
          keyOf(w) !== keyOf(week) && // a day next to the shown one, in the same week
          all.findIndex((x) => keyOf(x) === keyOf(w)) === i &&
          !isFresh(cache.current, w, freshSec, timeZone, weekStart),
      );
      if (need.length === 0) return;
      const got =
        need.length === 1
          ? [await loadWeek(userId, need[0], timeZone, () => fetchCalendar(need[0].start, need[0].end))]
          : await loadWeeksAround(userId, need[0], need[1], timeZone, fetchCalendarAround);
      got.forEach((r, i) => r.ok && keep(need[i], r)); // only a look ahead: the dates load normally when shown
      showAll();
    },
    [settings, userId, openFocus, reportCopy],
  );

  // Pick up the partner's changes: every refreshSec, and when the app comes back to the front.
  useEffect(() => {
    if (!online) return; // offline: back online reloads (below)
    const timer = setInterval(() => reload(), settings.refreshSec * 1000);
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reload, settings.refreshSec, online]);

  // Back online: load fresh (the saved copies shown meanwhile may be old).
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) {
      cache.current.clear();
      reload();
    }
    wasOnline.current = online;
  }, [online, reload]);

  // Changes waiting on this device were sent: load fresh (a waiting answer is now on the server).
  useEffect(() => {
    const onSent = () => {
      cache.current.clear();
      reload();
    };
    window.addEventListener(OUTBOX_SENT_EVENT, onSent);
    return () => window.removeEventListener(OUTBOX_SENT_EVENT, onSent);
  }, [reload]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.kind === "error" || toast.booked ? 6000 : 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // The Show panel: what the everyday screen shows. Shown at once, saved in the background
  // (one save after another, so the last choice is the one kept).
  const [show, setShow] = useState<ShowChoice>(initialShow);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  function changeShow(next: ShowChoice) {
    setShow(next);
    saving.current = saving.current.then(async () => {
      const r = await saveCalendarShow(next);
      if (!r.ok) setToast({ kind: "error", text: r.error });
    });
  }
  // Offline: nothing can be dragged or resized (it couldn't be saved; better than snapping back).
  const events = useMemo(() => {
    const all = data ? buildEvents(data, screen, show, t) : [];
    return online ? all : all.map((e) => ({ ...e, editable: false }));
  }, [data, screen, show, online, t]);
  const segments = useMemo(() => (data ? segmentsOf(data) : []), [data]);
  const matchable = useMemo(() => (data ? matchableOf(data) : []), [data]);

  // Reload first, then say "done": so the next tap already sees the new free time / appointment.
  const done = async (text: string, booked?: BookedVisit) => {
    setOpen(null);
    cache.current.clear(); // something changed: load everything fresh
    await reload();
    // Just booked my own patient, for a coming time: the toast also opens the message for them.
    setToast({ kind: "ok", text, booked: booked && Date.parse(booked.end) > Date.now() ? booked : undefined });
  };

  /** My own free-time blocks in the loaded dates, as numbers (ms). */
  const myFree: Span[] = useMemo(
    () =>
      (data?.availability ?? [])
        .filter((b) => b.userId === data?.me.id)
        .map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) })),
    [data],
  );

  // Sliding (finger or touchpad) and the ‹ › buttons: to the next / previous dates.
  const { go, toMiddle } = useStripPaging(scrollerRef, mounted && gridHeight !== undefined, {
    onStep: (step) => (step === 1 ? api()?.next() : api()?.prev()),
    pageWidth: () => (scrollerRef.current ? scrollerRef.current.clientWidth - axisWidth(scrollerRef.current) : 0),
    quietMs: settings.wheelQuietMs,
    rtl: dir === "rtl",
  });

  /** "sd-period-start" / "sd-period-end" on the first / last day of a week (both on every day in Day view);
   *  "sd-weekend" on days that are not working days. */
  function periodEdges(day: number, view: string): string[] {
    const weekend = settings.workingDays.includes(day) ? [] : ["sd-weekend"];
    if (view === "stripDay") return ["sd-period-start", "sd-period-end", ...weekend];
    return [
      ...weekend,
      ...(day === settings.weekStart ? ["sd-period-start"] : []),
      ...(day === (settings.weekStart + 6) % 7 ? ["sd-period-end"] : []),
    ];
  }

  /** Show the dates around `iso` (the period it's in becomes the middle one). */
  function showDatesAround(iso: string, view: ViewType = viewType) {
    const anchor = shiftDays(iso, settings.timeZone, -daysOf(view));
    const cal = api();
    // One redraw for both (changeView alone may keep the old date).
    cal?.batchRendering(() => {
      if (view !== viewType) cal.changeView(view);
      cal.gotoDate(anchor);
    });
  }

  // Phones whose browser can't drive the hours column by the sideways slide itself (globals.css
  // `sd-follow`): it follows here, from each scroll event.
  useEffect(() => {
    const box = scrollerRef.current;
    if (!box || gridHeight === undefined || CSS.supports("animation-timeline: scroll()")) return;
    const follow = () => box.style.setProperty("--sd-x", `${box.scrollLeft}px`);
    follow();
    box.addEventListener("scroll", follow, { passive: true });
    return () => box.removeEventListener("scroll", follow);
  }, [gridHeight]);

  // The calendar opens at the opening hour (or the focused appointment's): FullCalendar draws the
  // whole day, the box scrolls. Once, when first drawn.
  const openedAt = useRef(false);
  useEffect(() => {
    // The box that scrolls up/down: the inner one on phones, else the whole calendar box.
    const v = vRef.current;
    const box = v && getComputedStyle(v).overflowY === "auto" ? v : scrollerRef.current;
    if (openedAt.current || !box || gridHeight === undefined) return;
    const lane = box.querySelector<HTMLElement>(`td.fc-timegrid-slot-lane[data-time="${openHour}:00"]`);
    const body = box.querySelector<HTMLElement>(".fc-timegrid-body");
    if (!lane || !body) return;
    openedAt.current = true;
    // That hour's label (it sits on the hour's line) right under the row of dates, which stays on top.
    const label = lane.offsetHeight / 5; // the labels themselves may not be drawn yet
    box.scrollTop = lane.getBoundingClientRect().top - body.getBoundingClientRect().top - label;
    toMiddle();
  }, [gridHeight, openHour, toMiddle]);

  // While the weeks slide, the hours column is glass (globals.css `.sd-sliding`); standing on a week it is solid,
  // because the end of the week before lies under it. A class, not React state: no redraw while sliding.
  useEffect(() => {
    const box = scrollerRef.current;
    if (!box || gridHeight === undefined || !settings.glassHours) return;
    const look = () => {
      const page = box.clientWidth - axisWidth(box);
      const off = Math.abs(box.scrollLeft) % page;
      box.classList.toggle("sd-sliding", Math.min(off, page - off) > 1);
    };
    box.addEventListener("scroll", look, { passive: true });
    return () => box.removeEventListener("scroll", look);
  }, [gridHeight, settings.glassHours]);

  /** A sensible start for a new item: now (on the grid) if it's in view, else the first shown day. */
  function defaultStart(): string {
    const now = nextGridTime(new Date(), settings.timeZone, settings.gridMin);
    const r = range.current;
    if (!r || (Date.parse(now) >= Date.parse(r.start) && Date.parse(now) < Date.parse(r.end))) return now;
    return fromLocalParts(toLocalParts(r.start, settings.timeZone).date, settings.openAt, settings.timeZone) ?? now;
  }

  /**
   * Everyday calendar: tapping (or dragging over) a time. In green: book. Elsewhere: ask first.
   * A tap books the default length, but not past the end of the free time it starts in.
   */
  function tapSchedule(start: string, end: string, isTap: boolean) {
    if (!data) return;
    const t = Date.parse(start);
    const seg = segments.find((s) => s.start <= t && t < s.end);
    const until = (segEnd: number) => (isTap ? iso(Math.min(Date.parse(end), segEnd)) : end);
    if (seg?.kind === bookableKind(data)) {
      // With the first partner shown in green there; the booking window's "With" lists the others.
      const partnerId = seg.partners.find((id) => !show.hiddenShared.includes(id)) ?? seg.partners[0];
      return setOpen({ type: "book", start, end: until(seg.end), partnerId });
    }
    const partnerIds = data.partners.map((p) => p.id);
    if (partnerIds.length > 0 && seg?.kind === "mine") {
      return setOpen({ type: "notFree", situation: "onlyMe", start, end: until(seg.end), partnerIds });
    }
    // I'm not open here: never say who is (I book only in my own open slots).
    setOpen({ type: "notFree", situation: "noSlot", start, end, partnerIds });
  }

  /**
   * "+" on the everyday calendar: the booking window, at the next green time (the times can be changed there).
   * With no green in the dates shown: as a tap at "now" (which asks first).
   */
  function addAppointment() {
    if (!data) return;
    // The dates shown (the days on either side are drawn too, for sliding).
    const r = range.current;
    const shown = (s: Span) => !r || (s.end > Date.parse(r.start) && s.start < Date.parse(r.end));
    const green = segments.filter((s) => s.kind === bookableKind(data) && shown(s));
    const block = pickFreeBlock(green, Date.now());
    if (!block) {
      const start = defaultStart();
      return tapSchedule(start, addMinutes(start, settings.newItemDurationMin), true);
    }
    const start =
      block.start >= Date.now() ? iso(block.start) : nextGridTime(new Date(), settings.timeZone, settings.gridMin);
    const seg = green.find((s) => s.start <= Date.parse(start) && Date.parse(start) < s.end) ?? green[0];
    const partnerId = seg?.partners.find((id) => !show.hiddenShared.includes(id)) ?? seg?.partners[0];
    setOpen({ type: "book", start, end: addMinutes(start, settings.newItemDurationMin), partnerId });
  }

  /** "+" on the free-time screen. */
  function addFreeTime() {
    const start = defaultStart();
    setOpen({ type: "free", mode: "add", start, end: addMinutes(start, settings.newItemDurationMin) });
  }

  /** Free-time screen: a tap on a partner's (dashed) open time matches it; anywhere else adds an open slot. */
  function tapFree(start: string, end: string, isTap: boolean) {
    const at = Date.parse(start);
    const theirs = isTap ? matchable.find((s) => s.start <= at && at < s.end) : undefined;
    if (theirs) {
      const whose = joinNames(theirs.partners.map((id) => nameOf(id)), t);
      return setOpen({ type: "free", mode: "match", start: iso(theirs.start), end: iso(theirs.end), whose });
    }
    setOpen({ type: "free", mode: "add", start, end });
  }

  /** A free-time block was dragged or resized: save its new times. */
  async function onFreeMoved(info: EventDropArg | EventResizeDoneArg, old: FreeBlock) {
    const r = await changeFreeTime(old, { start: info.event.startStr, end: info.event.endStr }, old.visibleTo);
    cache.current.clear();
    if (!r.ok) {
      info.revert();
      return setToast({ kind: "error", text: r.error });
    }
    await reload();
    setToast({ kind: "ok", text: T.slotChanged });
  }

  async function onMoved(info: EventDropArg | EventResizeDoneArg) {
    const block = info.event.extendedProps.freeBlock as FreeBlock | undefined;
    if (block) return onFreeMoved(info, block);
    const id = info.event.id;
    const r = await moveAppointment(id, info.event.startStr, info.event.endStr);
    cache.current.clear();
    if (!r.ok) {
      info.revert();
      setToast({ kind: "error", text: r.error });
    } else {
      setToast({ kind: "ok", text: T.timeChanged });
    }
    reload();
  }

  // A booking request just approved or declined stays in its box (showing the reply for the patient)
  // even after the reload took a declined one off the calendar.
  const [decided, setDecided] = useState<Appointment | null>(null);
  const appointment =
    open?.type === "appointment"
      ? (data?.appointments.find((a) => a.id === open.id) ?? (decided?.id === open.id ? decided : undefined))
      : undefined;

  const partners = data?.partners ?? [];
  function nameOf(id: string) {
    return partners.find((p) => p.id === id)?.name ?? "";
  }
  /** The partner in an appointment of mine (a current partner), for its box. */
  const partnerIn = (ids: string[]): Person | null => partners.find((p) => ids.includes(p.id)) ?? null;

  return (
    <div className="sd-cal-screen -mt-1.5 flex flex-1 flex-col gap-2 lg:-mt-2 lg:gap-4">
      {/* Free-time screen: what it shows, and the way back. */}
      {screen === "free" && (
        <div className="flex items-center gap-3 rounded-card bg-surface-2 p-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-headline text-ink">{T.editingSlots}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-footnote text-ink-2">
              <FreeKey withPartner={partners.length > 0} />
              {partners.length > 0 && (
                <span className="flex items-center gap-1">
                  <span style={{ ...SWATCH, border: "1.5px dashed var(--sd-match-line)" }} />{" "}
                  {partners.length === 1 ? T.partnerSlotNamed(partners[0].name) : T.partnersSlot} {T.tapToMatch}
                </span>
              )}
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setOpen({ type: "templates" })}
                {...guard(t.schedule.templates, !data)}
                className={buttonClass("tinted", "small")}
              >
                {t.schedule.templates}
              </button>
            </div>
          </div>
          <Button variant="filled" onClick={() => setScreen("schedule")}>{t.common.done}</Button>
        </div>
      )}

      {/* The top row (redesign 2). Phones: Day | Week, then the filter and +, both in the light fill (the month and
          year are the header's title; ‹ Today › floats at the bottom). Computers: the title, ‹ Today ›, Day | Week,
          filter, +. The month and year are those of the first day shown. Above the grid (z): its menus open over it;
          while one is open, above everything (the date pill, the tab bar), so a tap anywhere only closes it. */}
      <div className="relative z-20 has-data-menu-layer:z-40 flex items-center gap-2 lg:gap-3">
        <h1 className="me-auto hidden text-title text-ink lg:block" aria-live="polite">
          {monthTitle.month} <span className="font-normal text-ink-2">{monthTitle.year}</span>
        </h1>
        <DateSteps go={go} today={() => showDatesAround(new Date().toISOString())} className="hidden bg-surface shadow-float lg:flex" />
        <Segmented
          label={T.view}
          className="me-auto w-32 lg:me-0 lg:w-40"
          value={viewType}
          onChange={(type) => {
            // Week -> Day: today if it's in the week shown, else the week's first day. Day -> Week: that day's week.
            const r = range.current;
            if (!r) return;
            const now = Date.now();
            const inWeek = now >= Date.parse(r.start) && now < Date.parse(r.end);
            showDatesAround(type === "stripDay" && inWeek ? new Date(now).toISOString() : r.start, type);
          }}
          options={[
            { value: "stripDay", label: T.day },
            { value: "stripWeek", label: T.week },
          ]}
        />
        {screen === "schedule" ? (
          <>
            {/* What to show: each partner's both-free times, Just Mine, and appointments by partner. */}
            <ShowPanel partners={partners} show={show} onChange={changeShow} disabled={!online} />
            <AddMenu disabled={!data} onAppointment={addAppointment} onSlots={() => setScreen("free")} />
          </>
        ) : (
          <IconButton label={T.newSlot} tone="soft" {...guard(T.newSlot, !data)} onClick={addFreeTime}>
            <Icon name="plus" weight={2.4} />
          </IconButton>
        )}
      </div>

      {/* Offline, and this week was never saved on the device (quiet, not an error). */}
      {notSaved && !online && <p role="status" className="text-subhead text-ink-2">{t.offline.notSavedOffline}</p>}

      {mounted && (
        // The box scrolls: up/down for the hours (the row of dates stays on top), sideways between
        // the three weeks drawn (it stops on a week). It fills the screen below the toolbar.
        // On phones these are two boxes, one inside the other (`.sd-strip-v` in globals.css): the
        // outer one only slides sideways, the inner one only scrolls the hours, so a finger never
        // moves both ways at once.
        <div ref={gridRef} className="sd-calendar">
          {gridHeight !== undefined && (
          <div
            ref={scrollerRef}
            className="sd-strip"
            style={{ height: gridHeight, "--sd-axis-phone": `${settings.axisPx}px`, "--sd-axis-wide": `${settings.axisWidePx}px` } as CSSProperties}
          >
            {/* Where sliding may stop: the start of each of the three weeks (phones). */}
            {[0, 1, 2].map((k) => (
              <div key={k} className="sd-snap sd-snap-outer" style={{ "--sd-page": k } as CSSProperties} />
            ))}
            <div ref={vRef} className="sd-strip-v">
            <div ref={stripRef} className="sd-strip-inner">
            {/* The same, on computers (one box scrolls both ways there). */}
            {[0, 1, 2].map((k) => (
              <div key={k} className="sd-snap sd-snap-inner" style={{ "--sd-page": k } as CSSProperties} />
            ))}
            <FullCalendar
              ref={calendarRef}
              plugins={[timeGridPlugin, interactionPlugin, luxonPlugin]}
              views={{
                stripWeek: { type: "timeGrid", duration: { weeks: 3 }, dateIncrement: { weeks: 1 } },
                stripDay: { type: "timeGrid", duration: { days: 3 }, dateIncrement: { days: 1 } },
              }}
              initialView="stripWeek"
              initialDate={initialDate}
              headerToolbar={false}
              // No line at the edges of the dates shown (next to the hours, and at the right edge):
              // the first and last day of each week (each day, in Day view). `dow` = the weekday.
              dayHeaderClassNames={(arg: { dow: number; view: { type: string } }) => periodEdges(arg.dow, arg.view.type)}
              dayCellClassNames={(arg: { dow: number; view: { type: string } }) => periodEdges(arg.dow, arg.view.type)}
              dayHeaderContent={(arg: DayHeaderContentArg) => {
                const fmt = (d: Date, f: Parameters<typeof arg.view.calendar.formatDate>[1]) =>
                  arg.view.calendar.formatDate(d, f);
                const isDay = arg.view.type === "stripDay";
                // A new month starting in the middle of a week: "Jan 1" (the corner has the first day's month).
                const newMonth = !isDay && fmt(arg.date, { day: "numeric" }) === "1" && arg.dow !== settings.weekStart;
                return (
                  <div className="flex h-13 flex-col items-center justify-center gap-0.5 font-normal text-ink lg:h-11.5 lg:flex-row lg:gap-1.5">
                    <span className="text-[0.6875rem] lg:text-footnote">
                      {isDay ? fmt(arg.date, { weekday: "long" }) : T.weekdayShort(fmt(arg.date, { weekday: "short" }))}
                    </span>
                    <span
                      className={`flex h-6.5 min-w-6.5 items-center justify-center rounded-full px-1 text-sm lg:h-7 lg:min-w-7 lg:text-subhead ${
                        arg.isToday ? "bg-today font-semibold text-today-text" : ""
                      }`}
                    >
                      {newMonth ? fmt(arg.date, { month: "short", day: "numeric" }) : fmt(arg.date, { day: "numeric" })}
                    </span>
                  </div>
                );
              }}
              slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
              eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
              timeZone={settings.timeZone}
              locales={[heLocale, enGbLocale]}
              locale={settings.formatLocale}
              direction={dir}
              firstDay={settings.weekStart}
              slotMinTime={settings.dayStart}
              slotMaxTime={settings.dayEnd}
              slotDuration={{ minutes: settings.rowMin }}
              snapDuration={{ minutes: settings.gridMin }}
              allDaySlot={false}
              // Today's column: a red line with a dot. The pill and the line across every week: strip-overlay.tsx.
              nowIndicator
              // The whole day: the box around scrolls (and keeps the hours in view between weeks).
              height="auto"
              stickyHeaderDates
              selectable={online /* offline: a time can't be booked or marked */}
              selectMirror
              selectMinDistance={5}
              longPressDelay={settings.longPressMs}
              editable={false /* each block says whether it can be dragged */}
              events={events}
              datesSet={(info: DatesSetArg) => {
                const view = info.view.type as ViewType;
                setViewType(view); // same value -> React doesn't redraw
                // Three periods are drawn: the middle one is shown.
                const days = daysOf(view);
                const want = {
                  start: shiftDays(info.startStr, settings.timeZone, days),
                  end: shiftDays(info.startStr, settings.timeZone, 2 * days),
                };
                // FullCalendar repeats this on every redraw: reload only when the dates really changed.
                const r = range.current;
                if (r && keyOf(r) === keyOf(want)) return;
                range.current = want;
                setShownStart(want.start);
                setNotSaved(false);
                toMiddle(); // new dates (Today, Week / Day): back on the middle one
                // Already loaded (with the page, or ahead for sliding): show it at once, with the
                // dates on either side. Refresh it only if it was loaded a while ago; then look ahead again.
                const c = cache.current;
                const ahead = loadedFor(c, want);
                const { before, after } = aroundOf(want, settings.timeZone);
                if (ahead) setData(mergeCalendarData(ahead, loadedFor(c, before), loadedFor(c, after)));
                if (ahead && isFresh(c, want, settings.freshSec, settings.timeZone, settings.weekStart)) {
                  openFocus(ahead, want);
                  reload(true);
                } else reload();
              }}
              dateClick={(info: DateClickArg) => {
                if (!data || !online) return; // offline: nothing can be added

                const end = addMinutes(info.dateStr, settings.newItemDurationMin);
                if (screen === "free") tapFree(info.dateStr, end, true);
                else tapSchedule(info.dateStr, end, true);
              }}
              select={(info: DateSelectArg) => {
                info.view.calendar.unselect();
                if (!data) return;
                if (screen === "free") tapFree(info.startStr, info.endStr, false);
                else tapSchedule(info.startStr, info.endStr, false);
              }}
              eventClick={(info: EventClickArg) => {
                const props = info.event.extendedProps;
                if (screen === "free" && props.freeBlock) {
                  const b = props.freeBlock as FreeBlock;
                  return setOpen({ type: "free", mode: "edit", start: b.start, end: b.end, visibleTo: b.visibleTo });
                }
                if (screen === "schedule" && props.appointmentId) setOpen({ type: "appointment", id: props.appointmentId as string });
              }}
              eventDrop={onMoved}
              eventResize={onMoved}
              // While marking a time or dragging, the marked part already has the color it will end up with:
              // near-black for an appointment; on the free-time screen pale grey, green where my partner is free too.
              eventClassNames={(arg: EventContentArg) => (arg.isMirror ? [`sd-mirror-${screen}`] : [])}
              eventContent={(arg: EventContentArg) => {
                // Green where a partner who would see it is open (a dragged block keeps its "visible to").
                const dragged = arg.event.extendedProps.freeBlock as FreeBlock | undefined;
                const green =
                  arg.isMirror && screen === "free" && arg.event.start && arg.event.end && data
                    ? data.partners.length > 0
                      ? partsInside(arg.event.start.getTime(), arg.event.end.getTime(), partnerFreeOf(data, dragged?.visibleTo ?? null))
                      : [{ top: 0, height: 1 }] // with no partner, my open time is green
                    : [];
                const greenLayer = green.map((p, i) => (
                  <div key={`g${i}`} className="sd-mirror-green absolute inset-x-0" style={{ top: `${p.top * 100}%`, height: `${p.height * 100}%` }} />
                ));
                if (arg.isMirror && screen === "free" && !arg.event.extendedProps.booked) {
                  return (
                    <div className="relative h-full overflow-hidden text-xs leading-tight">
                      {greenLayer}
                      <div className="relative px-1 py-0.5">{arg.timeText}</div>
                    </div>
                  );
                }
                if (arg.event.display === "background") {
                  // A small label at the top, where there is one (who is open in green, "<partner> is open", a faded appointment).
                  // One line; each name cut at its own end with "…" in narrow week columns (cut-line.tsx).
                  return arg.event.title ? (
                    <CutLine text={arg.event.title} className="sd-bg-label px-1.5 pt-1 text-[11px] leading-tight" />
                  ) : null;
                }
                // My free time: "Free", and my appointments inside it as small labels at their times.
                const booked = arg.event.extendedProps.booked as Booked[] | undefined;
                if (booked) {
                  return (
                    <div className="relative h-full overflow-hidden text-xs leading-tight">
                      {greenLayer}
                      <div className="relative px-1 py-0.5 font-medium">{arg.event.title}</div>
                      {typeof arg.event.extendedProps.visibility === "string" && (
                        <div className="relative truncate px-1 text-[10px]">
                          {arg.event.extendedProps.visibility}
                        </div>
                      )}
                      {booked.map((b, i) => (
                        <div
                          key={i}
                          className="sd-booked-label absolute inset-x-0.5 overflow-hidden rounded px-1 text-[10px] leading-tight"
                          style={{ top: `${b.top * 100}%`, height: `${b.height * 100}%` }}
                        >
                          <span className="block truncate">{b.title}</span>
                        </div>
                      ))}
                    </div>
                  );
                }
                // The procedure, then who's with me ("with Lexie", "Assisting Lexie"). Day view: also the time.
                const isDay = arg.view.type === "stripDay";
                // A waiting booking request: "Waiting · Filling · Lexie", the name from this device (else the code).
                const waiting = arg.event.extendedProps.waiting as
                  | { procedure: string | null; patientId: string | null; patientCode: string | null }
                  | undefined;
                const title = waiting
                  ? waitingTitle(waiting.procedure, (waiting.patientId && local.byId.get(waiting.patientId)?.name) || waiting.patientCode, t.booking)
                  : arg.event.title;
                return (
                  <div className="h-full overflow-hidden px-1 py-0.75 text-xs leading-tight lg:px-1.5">
                    <div className="text-[11px] break-normal">{title}</div>
                    {arg.event.extendedProps.subtitle &&
                      (!isDay && settings.phoneWeekNameOnly ? (
                        // Phone week: only the name (CSS picks the line by screen; calendar.phoneWeekNameOnly).
                        <>
                          <CutLine text={arg.event.extendedProps.subtitle as string} className="sd-ev-names sd-names-full text-[10px]" />
                          <CutLine text={arg.event.extendedProps.subtitleName as string} className="sd-ev-names sd-names-short text-[10px]" />
                        </>
                      ) : (
                        <CutLine text={arg.event.extendedProps.subtitle as string} className="sd-ev-names text-[10px]" />
                      ))}
                    {/* Times read left to right in Hebrew too ("10:00 - 12:00", not "12:00 - 10:00"). */}
                    {isDay && <div><bdi dir="ltr">{arg.timeText}</bdi></div>}
                  </div>
                );
              }}
            />
            <StripOverlay
              stripRef={stripRef}
              layoutKey={`${viewType}|${shownStart}|${gridHeight}`}
              timeZone={settings.timeZone}
              rowMin={settings.rowMin}
              clockTickSec={settings.clockTickSec}
            />
            </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* Phones: ‹ Today › floats in glass above the tab bar, on both screens. */}
      <DateSteps
        go={go}
        today={() => showDatesAround(new Date().toISOString())}
        className="sd-date-pill sd-on-card fixed z-20 flex lg:hidden"
      />

      {toast && (
        <div className="sd-toast-bottom fixed inset-x-4 z-40 mx-auto max-w-md">
          {toast.kind === "error" ? (
            <p role="alert" className="rounded-card bg-danger px-4 py-3 text-subhead text-white shadow-lg">{toast.text}</p>
          ) : (
            <div className="flex items-center rounded-card bg-ink text-subhead text-page shadow-lg">
              <p role="status" className="min-w-0 flex-1 px-4 py-3">{toast.text}</p>
              {toast.booked && (
                <button
                  type="button"
                  aria-label={t.booking.messageTitle}
                  onClick={() => {
                    setMessaging(toast.booked);
                    setToast(null);
                  }}
                  className="sd-press flex min-h-11 shrink-0 items-center gap-2 rounded-card px-4 font-semibold text-page"
                >
                  <Icon name="copy" size={18} />
                  <span className="sd-press-text">{t.booking.message}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {open?.type === "book" && data && (
        <BookingDialog
          settings={settings}
          me={data.me}
          partners={partners}
          partnerId={open.partnerId}
          start={open.start}
          end={open.end}
          withPartner={open.withPartner}
          local={local}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      )}
      {messaging && (
        <AppointmentMessage
          appointmentId={messaging.appointmentId}
          start={messaging.start}
          name={local.byId.get(messaging.patientId)?.name}
          phone={local.byId.get(messaging.patientId)?.phone}
          settings={settings}
          onClose={() => setMessaging(undefined)}
        />
      )}
      {open?.type === "notFree" && (
        <NotFreeDialog
          partnerNames={open.partnerIds.map(nameOf)}
          situation={open.situation}
          onAddSlot={() => {
            setScreen("free");
            setOpen({ type: "free", mode: "add", start: open.start, end: open.end });
          }}
          onBookWithoutPartner={() => setOpen({ type: "book", start: open.start, end: open.end, withPartner: false })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.type === "info" && <InfoDialog title={open.title} message={open.message} onClose={() => setOpen(null)} />}
      {open?.type === "free" && (
        <FreeTimeDialog
          settings={settings}
          mode={open.mode}
          partnerName={open.whose}
          start={open.start}
          end={open.end}
          myFree={myFree}
          myBlocks={data?.availability.filter((b) => b.userId === data.me.id) ?? []}
          partners={data?.partners ?? []}
          visibleTo={open.visibleTo}
          onAlreadyFree={() => setOpen({ type: "info", title: T.alreadyOpenTitle, message: T.alreadyOpen })}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      )}
      {open?.type === "templates" && (
        <TemplatesDialog settings={settings} partners={partners} onClose={() => setOpen(null)} onApplied={done} />
      )}
      {appointment && data && (
        <AppointmentDialog
          settings={settings}
          appointment={appointment}
          me={data.me}
          partner={partnerIn(appointment.participants.map((p) => p.userId))}
          others={data.others}
          local={local}
          back={backTo ?? undefined}
          onClose={() => {
            setOpen(null);
            setBackTo(null);
            setDecided(null);
          }}
          onDone={(text) => {
            setBackTo(null);
            return done(text);
          }}
          requests={requests}
          onDecided={(_, queued) => {
            setDecided(appointment);
            if (queued) return; // it waits on this device: the calendar already shows it (useOutbox)
            cache.current.clear();
            reload();
            router.refresh(); // the booking-requests inbox (in the layout) drops the decided request
          }}
        />
      )}
      {local.unavailable && (
        <p role="alert" className="text-subhead text-danger">
          This browser won&apos;t store patient names (private window?). Names can&apos;t be shown or saved here.
        </p>
      )}
    </div>
  );
}

const noSubscribe = () => () => {};
/** The hours column's width on this screen (`--sd-axis`: wider on computers). */
const axisWidth = (scroller: HTMLElement) => scroller.querySelector<HTMLElement>(".sd-hours")?.offsetWidth ?? 0;

/** "+": a menu, New Appointment or Open Slots. */
function AddMenu({ disabled, onAppointment, onSlots }: { disabled: boolean; onAppointment: () => void; onSlots: () => void }) {
  const t = useT();
  const T = t.calendar;
  const { offline } = useNeedsInternet();
  return (
    <MenuButton label={offline ? t.offline.needsInternetFor(T.add) : T.add} icon="plus" iconWeight={2.4} disabled={disabled || offline}>
      {(close) => (
        <>
          <MenuItem round icon="calendarPlus" label={T.newAppointment} detail={T.bookIntoTime} onClick={() => { close(); onAppointment(); }} />
          <MenuItem round icon="clock" label={T.openSlots} detail={T.changeWhenOpen} onClick={() => { close(); onSlots(); }} />
        </>
      )}
    </MenuButton>
  );
}

/** ‹ | Today | › : a week back or on (a day in Day view), and back to today. */
function DateSteps({ go, today, className }: { go: (step: 1 | -1) => void; today: () => void; className: string }) {
  const T = useT().calendar;
  const arrow = "sd-press flex h-9 w-10 items-center justify-center rounded-full text-ink [--sd-press-bg:var(--sd-fill)] [--sd-press-ink:var(--sd-ink)] lg:w-8";
  const line = <span aria-hidden className="h-5 w-px bg-separator lg:hidden" />;
  return (
    <div className={`h-11 items-center rounded-full px-0.5 lg:h-10 lg:px-1 ${className}`}>
      <button type="button" className={arrow} aria-label={T.previous} title={T.previous} onClick={() => go(-1)}>
        <Icon name="back" size={18} weight={2.2} />
      </button>
      {line}
      <button
        type="button"
        className="sd-press flex h-9 items-center rounded-full px-3.5 text-subhead font-semibold text-ink [--sd-press-bg:var(--sd-fill)] [--sd-press-ink:var(--sd-ink)] lg:px-2.5"
        onClick={today}
      >
        <span className="sd-press-text">{T.today}</span>
      </button>
      {line}
      <button type="button" className={arrow} aria-label={T.next} title={T.next} onClick={() => go(1)}>
        <Icon name="forward" size={18} weight={2.2} />
      </button>
    </div>
  );
}

/** A color sample in the keys (12px square). */
const SWATCH: CSSProperties = {
  display: "inline-flex",
  flex: "none",
  alignItems: "center",
  justifyContent: "center",
  width: 12,
  minWidth: 12,
  height: 12,
  borderRadius: 3,
};

/** The colors of open slots, as a small key on the free-time screen: green = shared with a partner (or just "Open" with no partner), pale grey = only me. */
function FreeKey({ withPartner }: { withPartner: boolean }) {
  const T = useT().calendar;
  const item = (swatch: string, label: string) => (
    <span className="flex items-center gap-1">
      <span style={{ ...SWATCH, background: swatch }} /> {label}
    </span>
  );
  return (
    <>
      {item("var(--sd-bookable)", withPartner ? T.shared : T.open)}
      {withPartner && item("var(--sd-only-me)", T.onlyYou)}
    </>
  );
}
