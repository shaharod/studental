"use client";
/**
 * The calendar screen (day / week), drawn by FullCalendar. Two screens:
 *
 *  Everyday calendar ("schedule"): only what I can act on.
 *    - Green: my partner and I are both free -> tap there to book a patient with both of us.
 *    - Very pale grey: only I'm free (so I can see my own time, e.g. before planning something).
 *    - My appointments: filled = my patient, outlined = I assist. Tap to open, drag to move (owner only).
 *    - Tapping a time that isn't green asks first: book without my partner (only I'm free),
 *      book with my partner (only they're free: marks that time free for me). Neither free: add an open slot first.
 *  Editing my free time ("free", opened with the "Edit free time" button, closed with Done):
 *    - The same colors as the everyday calendar (green = both free, pale grey = only me).
 *    - My free time as see-through blocks on top: tap to change or remove, drag to move, drag the bottom edge to resize.
 *    - My partner's free time dashed, where I'm not free yet: tap to match it ("I'm free then too").
 *    - Tap anywhere else (or +) to add free time. "Copy last week" copies last week's free time into this week.
 *    - My appointments inside my free time show as small labels in the block.
 *
 * Swipe sideways (finger or touchpad) for the next / previous week or day (use-swipe-nav.ts).
 * The dates before and after are loaded ahead, so they appear with their appointments at once.
 * Opened from a patient's page ("Show in Calendar"): starts on that appointment's week with its box
 * open, and the box has "‹ Back to patient".
 * On a phone: hold, then drag an appointment. The data is reloaded every refreshSec to show the partner's changes.
 */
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
  WeekNumberContentArg,
  DatesSetArg,
  DayHeaderContentArg,
  EventClickArg,
  EventContentArg,
  EventDropArg,
} from "@fullcalendar/core";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { Button } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { APP_ROUTES, courseRoute, patientRoute } from "@/lib/app-routes";
import { bookableKind, buildEvents, matchableOf, partnerFreeOf, partsInside, segmentsOf, type Screen } from "@/lib/calendar/events";
import { copyPlan, shiftDays, weekOf } from "@/lib/calendar/copy-week";
import { pickFreeBlock, type IsoRange, type Span } from "@/lib/calendar/free-time";
import type { Booked, FreeBlock } from "@/lib/calendar/events";
import { addMinutes, fromLocalParts, nextGridTime, toLocalParts } from "@/lib/calendar/time";
import type { CalendarData, CalendarSettings } from "@/lib/calendar/types";
import { visibleToPartner, type VisibleTo } from "@/lib/calendar/visibility";
import { addAvailability, fetchCalendar, moveAppointment } from "@/server/calendar/actions";
import { AppointmentDialog } from "./appointment-dialog";
import { BookingDialog } from "./booking-dialog";
import { CopyWeekDialog } from "./copy-week-dialog";
import { useSwipeNav } from "./use-swipe-nav";
import { changeFreeTime } from "./free-time-change";
import { FreeTimeDialog } from "./free-time-dialog";
import { InfoDialog } from "./info-dialog";
import { NotFreeDialog, type NotFreeSituation } from "./not-free-dialog";

type Open =
  | { type: "book"; start: string; end: string; withPartner?: boolean }
  | { type: "free"; mode: "add" | "match" | "edit"; start: string; end: string; visibleTo?: VisibleTo }
  | { type: "notFree"; situation: NotFreeSituation; start: string; end: string }
  | { type: "info"; title: string; message: string }
  | { type: "appointment"; id: string }
  | { type: "copyWeek"; plan: (IsoRange & { visibleTo?: VisibleTo })[]; hadAny: boolean }
  | null;
type Toast = { kind: "ok" | "error"; text: string } | null;
type ViewType = "timeGridDay" | "timeGridWeek";

const iso = (t: number) => new Date(t).toISOString();

/** An appointment to open right away (from a patient's page). */
/** Open one appointment; its box gets a way back to where it came from (a patient's or a course's page). */
export type CalendarFocus = { appointmentId: string; at: string; patientCode?: string; courseId?: string };

export function CalendarView({
  settings,
  userId,
  focus,
}: {
  settings: CalendarSettings;
  userId: string;
  focus: CalendarFocus | null;
}) {
  const local = useLocalPatients(settings, userId);
  const router = useRouter();
  /** "‹ Back to patient / course" in the appointment box, when it was opened from that page. */
  const [backTo, setBackTo] = useState<{ href: string; label: string } | null>(null);
  /** The focus was handled (opened, or said it's gone): don't do it again. */
  const focusDone = useRef(false);
  const [screen, setScreen] = useState<Screen>("schedule");
  const [data, setData] = useState<CalendarData | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [working, setWorking] = useState(false);
  const range = useRef<{ start: string; end: string } | null>(null);
  const calendarRef = useRef<FullCalendar>(null);
  const api = () => calendarRef.current?.getApi();
  const gridRef = useRef<HTMLDivElement>(null);
  /** Calendar data already loaded, by dates ("start|end"): the current dates and the ones before and after. */
  const cache = useRef(new Map<string, CalendarData>());
  // Week or day view, for our own Week | Day switch. (The month and year are in the calendar's corner.)
  const [viewType, setViewType] = useState<ViewType>("timeGridWeek");

  // FullCalendar measures the screen, so draw it only in the browser (false while rendering on the server).
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);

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
        if (focus.courseId) setBackTo({ href: courseRoute(focus.courseId), label: "Back to course" });
        else if (focus.patientCode) setBackTo({ href: patientRoute(focus.patientCode), label: "Back to patient" });
        setOpen({ type: "appointment", id: focus.appointmentId });
      } else {
        setToast({ kind: "error", text: "That appointment isn't on the calendar anymore." });
      }
    },
    [focus, router],
  );

  /** Loads the dates shown (and, quietly, the dates before and after, for swiping). */
  const reload = useCallback(async () => {
    const shown = range.current;
    if (!shown) return;
    const r = await fetchCalendar(shown.start, shown.end);
    if (!r.ok) return setToast({ kind: "error", text: r.error });
    cache.current.set(`${shown.start}|${shown.end}`, r.data);
    if (range.current === shown) setData(r.data); // not if the dates changed meanwhile
    openFocus(r.data, shown);
    const days = Math.round((Date.parse(shown.end) - Date.parse(shown.start)) / 86_400_000); // 7 or 1
    for (const step of [days, -days]) {
      const next = { start: shiftDays(shown.start, settings.timeZone, step), end: shiftDays(shown.end, settings.timeZone, step) };
      const key = `${next.start}|${next.end}`;
      if (cache.current.has(key)) continue;
      fetchCalendar(next.start, next.end).then((n) => n.ok && cache.current.set(key, n.data));
    }
  }, [settings.timeZone, openFocus]);

  // Pick up the partner's changes: every refreshSec, and when the app comes back to the front.
  useEffect(() => {
    const timer = setInterval(reload, settings.refreshSec * 1000);
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reload, settings.refreshSec]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.kind === "error" ? 6000 : 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // The key's checkboxes: show or hide green / pale grey on the everyday screen (kept on this device).
  const showBoth = useSyncExternalStore(subscribeShow, () => readShow(SHOW_KEYS.both), () => true);
  const showOnlyMe = useSyncExternalStore(subscribeShow, () => readShow(SHOW_KEYS.onlyMe), () => true);
  const events = useMemo(
    () => (data ? buildEvents(data, screen, { both: showBoth, onlyMe: showOnlyMe }) : []),
    [data, screen, showBoth, showOnlyMe],
  );
  const segments = useMemo(() => (data ? segmentsOf(data) : []), [data]);
  const matchable = useMemo(() => (data ? matchableOf(data) : []), [data]);
  /** Free-time screen, while marking or dragging: where it will turn green (my partner is free there too). */
  const partnerFree = useMemo(() => (data ? partnerFreeOf(data) : []), [data]);

  // Reload first, then say "done": so the next tap already sees the new free time / appointment.
  const done = async (text: string) => {
    setOpen(null);
    cache.current.clear(); // something changed: load everything fresh
    await reload();
    setToast({ kind: "ok", text });
  };

  /** My own free-time blocks in the loaded dates, as numbers (ms). */
  const myFree: Span[] = useMemo(
    () =>
      (data?.availability ?? [])
        .filter((b) => b.userId === data?.me.id)
        .map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) })),
    [data],
  );

  // Swipe (finger or touchpad) and the ‹ › buttons: slide to the next / previous dates.
  const { slide, swiped } = useSwipeNav(gridRef, mounted, {
    onStep: (step) => (step === 1 ? api()?.next() : api()?.prev()),
    minPx: settings.swipeMinPx,
    animMs: settings.swipeAnimMs,
    longPressMs: settings.longPressMs,
    wheelQuietMs: settings.wheelQuietMs,
    rtl: settings.locale === "he",
  });

  /** "Copy last week": load last week's free time, then ask before copying it into the week shown. */
  async function copyLastWeek() {
    if (!data || !range.current) return;
    const week = weekOf(range.current.start, settings.timeZone, settings.weekStart);
    setWorking(true);
    const r = await fetchCalendar(shiftDays(week.start, settings.timeZone, -7), week.start);
    setWorking(false);
    if (!r.ok) return setToast({ kind: "error", text: r.error });
    const lastWeek = r.data.availability.filter((b) => b.userId === data.me.id);
    setOpen({ type: "copyWeek", plan: copyPlan(lastWeek, myFree, Date.now(), settings.timeZone), hadAny: lastWeek.length > 0 });
  }

  /** "Book with <partner>" from the warning: mark that time free for me (quietly), then book with them. */
  async function bookWithPartner(start: string, end: string) {
    setWorking(true);
    const r = await addAvailability(start, end);
    setWorking(false);
    if (!r.ok) {
      setOpen(null);
      return setToast({ kind: "error", text: r.error });
    }
    await reload();
    setOpen({ type: "book", start, end });
  }

  /** A sensible start for a new item: now (on the grid) if it's in view, else the first shown day. */
  function defaultStart(): string {
    const now = nextGridTime(new Date(), settings.timeZone, settings.gridMin);
    const r = range.current;
    if (!r || (Date.parse(now) >= Date.parse(r.start) && Date.parse(now) < Date.parse(r.end))) return now;
    return fromLocalParts(toLocalParts(r.start, settings.timeZone).date, settings.dayStart, settings.timeZone) ?? now;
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
    if (seg?.kind === bookableKind(data)) return setOpen({ type: "book", start, end: until(seg.end) });
    if (data.partner && seg?.kind === "mine") return setOpen({ type: "notFree", situation: "onlyMe", start, end: until(seg.end) });
    if (seg?.kind === "partner") return setOpen({ type: "notFree", situation: "onlyPartner", start, end: until(seg.end) });
    setOpen({ type: "notFree", situation: "neither", start, end });
  }

  /**
   * "+" on the everyday calendar: the booking window, at the next green time (the times can be changed there).
   * With no green in the dates shown: as a tap at "now" (which asks first).
   */
  function addAppointment() {
    if (!data) return;
    const green = segments.filter((s) => s.kind === bookableKind(data));
    const block = pickFreeBlock(green, Date.now());
    if (!block) {
      const start = defaultStart();
      return tapSchedule(start, addMinutes(start, settings.newItemDurationMin), true);
    }
    const start =
      block.start >= Date.now() ? iso(block.start) : nextGridTime(new Date(), settings.timeZone, settings.gridMin);
    setOpen({ type: "book", start, end: addMinutes(start, settings.newItemDurationMin) });
  }

  /** "+" on the free-time screen. */
  function addFreeTime() {
    const start = defaultStart();
    setOpen({ type: "free", mode: "add", start, end: addMinutes(start, settings.newItemDurationMin) });
  }

  /** Free-time screen: a tap on my partner's (dashed) free time matches it; anywhere else adds free time. */
  function tapFree(start: string, end: string, isTap: boolean) {
    const t = Date.parse(start);
    const theirs = isTap ? matchable.find((s) => s.start <= t && t < s.end) : undefined;
    if (theirs) return setOpen({ type: "free", mode: "match", start: iso(theirs.start), end: iso(theirs.end) });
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
    setToast({ kind: "ok", text: "Open slot changed." });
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
      setToast({ kind: "ok", text: "Time changed." });
    }
    reload();
  }

  const appointment = open?.type === "appointment" ? data?.appointments.find((a) => a.id === open.id) : undefined;


  const partnerName = data?.partner?.name ?? null;

  return (
    <div className="flex flex-col gap-3 pb-20">
      {/* Free-time screen: what it shows, and the way back. */}
      {screen === "free" && (
        <div className="flex items-center gap-3 rounded-xl bg-zinc-100 p-3 dark:bg-zinc-800">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-sm font-medium">Editing your open slots</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
              <FreeKey withPartner={!!partnerName} />
              {partnerName && (
                <span className="flex items-center gap-1">
                  <span style={{ ...SWATCH, border: "1.5px dashed var(--sd-match-line)" }} /> {partnerName} (tap to match)
                </span>
              )}
            </p>
            <button
              type="button"
              disabled={working || !data}
              onClick={copyLastWeek}
              className="mt-1 self-start rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-medium disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-900"
            >
              Copy last week
            </button>
          </div>
          <Button variant="primary" onClick={() => setScreen("schedule")}>Done</Button>
        </div>
      )}

      {/* Two columns. Top: moving between dates | Week / Day (the month and year are in the calendar's top corner).
          Everyday calendar, below: the color key | "Open slots", the same width as Week / Day, edges lined up. */}
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-3">
        <div className="flex items-center gap-1">
          <button type="button" className={`${toolBtn} w-9`} aria-label="Previous" onClick={() => slide(-1)}>‹</button>
          <button type="button" className={toolBtn} onClick={() => api()?.today()}>Today</button>
          <button type="button" className={`${toolBtn} w-9`} aria-label="Next" onClick={() => slide(1)}>›</button>
        </div>
        <Segmented
          label="View"
          className="w-full"
          value={viewType}
          onChange={(type) => api()?.changeView(type)}
          options={[
            { value: "timeGridWeek", label: "Week" },
            { value: "timeGridDay", label: "Day" },
          ]}
        />
        {screen === "schedule" && (
          <>
            {/* What the colors mean (free time only; appointments explain themselves). */}
            <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
              {data && (
                <FreeKey
                  withPartner={!!partnerName}
                  toggles={{
                    both: showBoth,
                    onlyMe: showOnlyMe,
                    onToggle: (which) => writeShow(SHOW_KEYS[which], !(which === "both" ? showBoth : showOnlyMe)),
                  }}
                />
              )}
            </p>
            <button type="button" className={`${toolBtn} w-full`} onClick={() => setScreen("free")}>
              Open slots
            </button>
          </>
        )}
      </div>

      {mounted && (
        // The outer box clips the calendar while it slides, so the page never scrolls sideways.
        <div className="overflow-x-clip">
          <div ref={gridRef} className="sd-calendar">
            <FullCalendar
              ref={calendarRef}
              plugins={[timeGridPlugin, interactionPlugin, luxonPlugin]}
              initialView="timeGridWeek"
              initialDate={focus?.at}
              headerToolbar={false}
              // The corner above the hours: the month and year of the first day shown, in the day headers' style.
              // (FullCalendar's week-number slot is the only content slot it has there.)
              weekNumbers
              weekNumberContent={(arg: WeekNumberContentArg) => {
                const fmt = (f: Intl.DateTimeFormatOptions) =>
                  new Intl.DateTimeFormat(settings.formatLocale, { ...f, timeZone: "UTC" }).format(arg.date); // FullCalendar's dates are "UTC-shaped"
                return (
                  <div className="flex flex-col items-center gap-0.5 py-1 font-normal" aria-label={fmt({ month: "long", year: "numeric" })}>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">{fmt({ month: "short" })}</span>
                    <span className="flex h-7 items-center text-xs font-medium">{fmt({ year: "numeric" })}</span>
                  </div>
                );
              }}
              dayHeaderContent={(arg: DayHeaderContentArg) => {
                const fmt = (d: Date, f: Parameters<typeof arg.view.calendar.formatDate>[1]) =>
                  arg.view.calendar.formatDate(d, f);
                const isDay = arg.view.type === "timeGridDay";
                // A new month starting in the middle of the dates shown: "Jan 1" (the corner has the first day's month).
                const newMonth = fmt(arg.date, { day: "numeric" }) === "1" && arg.date.getTime() !== arg.view.activeStart.getTime();
                return (
                  <div className="flex flex-col items-center gap-0.5 py-1 font-normal">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {fmt(arg.date, { weekday: isDay ? "long" : "short" })}
                    </span>
                    <span
                      className={`flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-sm ${
                        arg.isToday ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : ""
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
              direction={settings.locale === "he" ? "rtl" : "ltr"}
              firstDay={settings.weekStart}
              slotMinTime={settings.dayStart}
              slotMaxTime={settings.dayEnd}
              slotDuration={{ minutes: settings.rowMin }}
              snapDuration={{ minutes: settings.gridMin }}
              allDaySlot={false}
              nowIndicator
              height="auto"
              selectable
              selectMirror
              selectMinDistance={5}
              longPressDelay={settings.longPressMs}
              editable={false /* each block says whether it can be dragged */}
              events={events}
              datesSet={(info: DatesSetArg) => {
                setViewType(info.view.type as ViewType); // same value -> React doesn't redraw
                const want = { start: info.startStr, end: info.endStr };
                // FullCalendar repeats this on every redraw: reload only when the dates really changed.
                const r = range.current;
                if (r && r.start === want.start && r.end === want.end) return;
                range.current = want;
                // Already loaded ahead (swiping): show it at once, then refresh it.
                const ahead = cache.current.get(`${want.start}|${want.end}`);
                if (ahead) setData(ahead);
                reload();
              }}
              dateClick={(info: DateClickArg) => {
                if (!data || swiped()) return; // a swipe, not a tap
                const end = addMinutes(info.dateStr, settings.newItemDurationMin);
                if (screen === "free") tapFree(info.dateStr, end, true);
                else tapSchedule(info.dateStr, end, true);
              }}
              select={(info: DateSelectArg) => {
                info.view.calendar.unselect();
                if (!data || swiped()) return;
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
                // A dragged block hidden from my partner never turns green.
                const dragged = arg.event.extendedProps.freeBlock as FreeBlock | undefined;
                const green =
                  arg.isMirror && screen === "free" && arg.event.start && arg.event.end
                    ? data?.partner
                      ? dragged && !visibleToPartner(dragged.visibleTo, data.partner.id)
                        ? []
                        : partsInside(arg.event.start.getTime(), arg.event.end.getTime(), partnerFree)
                      : [{ top: 0, height: 1 }] // with no partner, my free time is green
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
                  // A small label at the top, where there is one ("<partner> is free", a faded appointment).
                  return arg.event.title ? (
                    <div className="truncate px-1 pt-0.5 text-[11px] text-zinc-600 dark:text-zinc-300">{arg.event.title}</div>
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
                        <div className="relative truncate px-1 text-[10px] text-zinc-600 dark:text-zinc-300">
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
                // Week view: just the procedure (columns are narrow). Day view: also the time and who's in it.
                const isDay = arg.view.type === "timeGridDay";
                return (
                  <div className="h-full overflow-hidden px-1 py-0.5 text-xs leading-tight">
                    <div className="font-medium break-words">{arg.event.title}</div>
                    {isDay && <div className="opacity-90">{arg.timeText}</div>}
                    {isDay && arg.event.extendedProps.subtitle && (
                      <div className="opacity-80">{arg.event.extendedProps.subtitle as string}</div>
                    )}
                  </div>
                );
              }}
            />
          </div>
        </div>
      )}

      {/* The + button: adds whatever the screen is about. */}
      <button
        type="button"
        aria-label={screen === "free" ? "New open slot" : "New appointment"}
        disabled={!data}
        onClick={screen === "free" ? addFreeTime : addAppointment}
        className="sd-fab-bottom fixed end-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-zinc-900 text-3xl leading-none text-white shadow-lg disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        +
      </button>

      {toast && (
        <div className="sd-toast-bottom fixed inset-x-4 z-40 mx-auto max-w-md">
          {toast.kind === "error" ? (
            <p role="alert" className="rounded-lg bg-red-700 px-4 py-3 text-sm text-white shadow-lg">{toast.text}</p>
          ) : (
            <p role="status" className="rounded-lg bg-zinc-900 px-4 py-3 text-sm text-white shadow-lg">{toast.text}</p>
          )}
        </div>
      )}

      {open?.type === "book" && data && (
        <BookingDialog
          settings={settings}
          me={data.me}
          partner={data.partner}
          start={open.start}
          end={open.end}
          withPartner={open.withPartner}
          local={local}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      )}
      {open?.type === "notFree" && (
        <NotFreeDialog
          partnerName={partnerName}
          situation={open.situation}
          busy={working}
          onBookWithPartner={() => bookWithPartner(open.start, open.end)}
          onBookWithoutPartner={() => setOpen({ type: "book", start: open.start, end: open.end, withPartner: false })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.type === "info" && <InfoDialog title={open.title} message={open.message} onClose={() => setOpen(null)} />}
      {open?.type === "free" && (
        <FreeTimeDialog
          settings={settings}
          mode={open.mode}
          partnerName={partnerName ?? undefined}
          start={open.start}
          end={open.end}
          myFree={myFree}
          myBlocks={data?.availability.filter((b) => b.userId === data.me.id) ?? []}
          partners={data?.partners ?? []}
          visibleTo={open.visibleTo}
          onAlreadyFree={() => setOpen({ type: "info", title: "Already Open", message: "You already have an open slot at this time." })}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      )}
      {open?.type === "copyWeek" && (
        <CopyWeekDialog plan={open.plan} hadAny={open.hadAny} onClose={() => setOpen(null)} onDone={done} />
      )}
      {appointment && data && (
        <AppointmentDialog
          settings={settings}
          appointment={appointment}
          me={data.me}
          partner={data.partner}
          others={data.others}
          local={local}
          back={backTo ?? undefined}
          onClose={() => {
            setOpen(null);
            setBackTo(null);
          }}
          onDone={(text) => {
            setBackTo(null);
            return done(text);
          }}
        />
      )}
      {local.unavailable && (
        <p role="alert" className="text-sm text-red-700">
          This browser won&apos;t store patient names (private window?). Names can&apos;t be shown or saved here.
        </p>
      )}
    </div>
  );
}

const noSubscribe = () => () => {};
const toolBtn =
  "h-9 rounded-lg border border-zinc-200 px-3 text-sm hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-800";

/** The key's checkboxes, kept on this device. Each is on unless turned off. */
const SHOW_KEYS = { both: "sd_calendar_show_both", onlyMe: "sd_calendar_show_only_me" } as const;
const SHOW_CHANGED = "sd_calendar_show_changed";
const readShow = (key: string) => localStorage.getItem(key) !== "off";
function writeShow(key: string, on: boolean) {
  localStorage.setItem(key, on ? "on" : "off");
  window.dispatchEvent(new Event(SHOW_CHANGED)); // tells useSyncExternalStore to read them again
}
function subscribeShow(onChange: () => void) {
  window.addEventListener(SHOW_CHANGED, onChange);
  return () => window.removeEventListener(SHOW_CHANGED, onChange);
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

type Toggles = { both: boolean; onlyMe: boolean; onToggle: (which: "both" | "onlyMe") => void };

/**
 * The colors of free time, as a small key: green = both free (or just "Free" with no partner), pale grey = only me.
 * With `toggles` (everyday screen), each is a checkbox: a small ✕ in its square when shown, none when hidden.
 * The squares' size and color are set right here (SWATCH), not in globals.css: the iPhone showed them blank otherwise.
 */
function FreeKey({ withPartner, toggles }: { withPartner: boolean; toggles?: Toggles }) {
  const item = (which: "both" | "onlyMe", swatch: string, label: string, ariaLabel: string) =>
    toggles ? (
      <button
        type="button"
        role="checkbox"
        aria-checked={toggles[which]}
        aria-label={ariaLabel}
        onClick={() => toggles.onToggle(which)}
        className="-my-1 flex items-center gap-1 py-1"
      >
        <span style={{ ...SWATCH, background: swatch }} aria-hidden>
          {toggles[which] && <span className="text-[8px] leading-none font-bold text-zinc-600 dark:text-zinc-300">✕</span>}
        </span>
        {label}
      </button>
    ) : (
      <span className="flex items-center gap-1">
        <span style={{ ...SWATCH, background: swatch }} /> {label}
      </span>
    );
  return (
    <>
      {item("both", "var(--sd-bookable)", withPartner ? "Both open" : "Open", withPartner ? "Show when you both have an open slot" : "Show your open slots")}
      {withPartner && item("onlyMe", "var(--sd-only-me)", "Only you", "Show when only you have an open slot")}
    </>
  );
}
