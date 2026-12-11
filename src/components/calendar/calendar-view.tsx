"use client";
/**
 * The calendar screen (day / week), drawn by FullCalendar.
 *
 *  - Background stripes: my free time, my partner's free time, and both free.
 *  - Blocks on top: appointments (the patient's name if it's on this device, otherwise the code).
 *  - Two separate modes:
 *      "Appointments": tap an empty time (or the + button) to book; tap an appointment to open it; drag to move.
 *        At a time I'm not free, a warning first: book as private (only me), or, if my partner is free
 *        then, "Book with <partner>" (marks that time free for me, then books with them).
 *      "Free time": tap an empty time (or +) to add free time; tap my free time to remove or change it.
 *  - Drag an appointment to move it; drag its bottom edge to resize. On a phone: hold, then drag.
 * The data is reloaded every few seconds-to-minutes (config) to show the partner's changes.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import FullCalendar from "@fullcalendar/react";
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
import { buildEvents } from "@/lib/calendar/events";
import { overlapsAny, pickFreeBlock, type Span } from "@/lib/calendar/free-time";
import { addMinutes, fromLocalParts, nextGridTime, toLocalParts } from "@/lib/calendar/time";
import type { CalendarData, CalendarSettings } from "@/lib/calendar/types";
import { addAvailability, fetchCalendar, moveAppointment } from "@/server/calendar/actions";
import { AppointmentDialog } from "./appointment-dialog";
import { BookingDialog } from "./booking-dialog";
import { Segmented } from "@/components/ui/segmented";
import { FreeTimeDialog } from "./free-time-dialog";
import { InfoDialog } from "./info-dialog";
import { NotFreeDialog } from "./not-free-dialog";

type Open =
  | { type: "book"; start: string; end: string; isPrivate?: boolean }
  | { type: "free"; mode: "add" | "edit"; start: string; end: string }
  | { type: "notFree"; start: string; end: string }
  | { type: "info"; title: string; message: string }
  | { type: "appointment"; id: string }
  | null;
type Toast = { kind: "ok" | "error"; text: string } | null;
type Mode = "schedule" | "free";
type ViewType = "timeGridDay" | "timeGridWeek";

export function CalendarView({ settings, userId }: { settings: CalendarSettings; userId: string }) {
  const local = useLocalPatients(settings.localDbName, userId);
  const [mode, setMode] = useState<Mode>("schedule");
  const [data, setData] = useState<CalendarData | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [working, setWorking] = useState(false);
  const range = useRef<{ start: string; end: string } | null>(null);
  const calendarRef = useRef<FullCalendar>(null);
  const api = () => calendarRef.current?.getApi();
  // What our own toolbar shows: the dates title ("Dec 6 – 12, 2026") and day/week.
  const [view, setView] = useState<{ title: string; type: ViewType }>({ title: "", type: "timeGridWeek" });

  // FullCalendar measures the screen, so draw it only in the browser (false while rendering on the server).
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);

  const reload = useCallback(async () => {
    if (!range.current) return;
    const r = await fetchCalendar(range.current.start, range.current.end);
    if (r.ok) setData(r.data);
    else setToast({ kind: "error", text: r.error });
  }, []);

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

  const events = useMemo(() => (data ? buildEvents(data) : []), [data]);

  // Reload first, then say "done": so the next tap already sees the new free time / appointment.
  const done = async (text: string) => {
    setOpen(null);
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

  /** Is my partner free for all of this time (marked free, and not in another appointment)? */
  function partnerFreeAt(start: string, end: string): boolean {
    const partnerId = data?.partner?.id;
    if (!data || !partnerId) return false;
    const s = Date.parse(start);
    const e = Date.parse(end);
    const marked = data.availability.some(
      (b) => b.userId === partnerId && Date.parse(b.start) <= s && e <= Date.parse(b.end),
    );
    const booked = data.appointments.some(
      (a) => a.participants.some((p) => p.userId === partnerId) && Date.parse(a.start) < e && s < Date.parse(a.end),
    );
    return marked && !booked;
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

  /** "+ Appointment": starts in my free time; with none in the dates shown, warns first (solo only). */
  function addAppointment() {
    const block = pickFreeBlock(myFree, Date.now());
    if (!block) {
      const start = defaultStart();
      const end = addMinutes(start, settings.newItemDurationMin);
      return setOpen({ type: "notFree", start, end });
    }
    const start =
      block.start >= Date.now()
        ? new Date(block.start).toISOString()
        : nextGridTime(new Date(), settings.timeZone, settings.gridMin);
    setOpen({ type: "book", start, end: addMinutes(start, settings.newItemDurationMin) });
  }

  /** "+" in free-time mode. */
  function addFreeTime() {
    const start = defaultStart();
    setOpen({ type: "free", mode: "add", start, end: addMinutes(start, settings.newItemDurationMin) });
  }

  /** Free-time mode: a tap inside one of my free blocks opens that block; elsewhere it adds new free time. */
  function tapFree(start: string, end: string, isTap: boolean) {
    const t = Date.parse(start);
    const block = isTap
      ? data?.availability.find((b) => b.userId === data.me.id && Date.parse(b.start) <= t && t < Date.parse(b.end))
      : undefined;
    if (block) return setOpen({ type: "free", mode: "edit", start: block.start, end: block.end });
    setOpen({ type: "free", mode: "add", start, end });
  }

  /** Appointments mode: tapping (or dragging over) an empty time books there if I'm free, else warns first. */
  function tapRange(start: string, end: string) {
    if (overlapsAny(myFree, { start: Date.parse(start), end: Date.parse(end) })) {
      return setOpen({ type: "book", start, end });
    }
    setOpen({ type: "notFree", start, end });
  }

  async function onMoved(info: EventDropArg | EventResizeDoneArg) {
    const id = info.event.id;
    const r = await moveAppointment(id, info.event.startStr, info.event.endStr);
    if (!r.ok) {
      info.revert();
      setToast({ kind: "error", text: r.error });
    } else {
      setToast({ kind: "ok", text: "Time changed." });
    }
    reload();
  }

  const appointment = open?.type === "appointment" ? data?.appointments.find((a) => a.id === open.id) : undefined;

  return (
    <div className="flex flex-col gap-3 pb-20">
      {/* Mode: what tapping the calendar does. The chosen one is dark. */}
      <Segmented
        label="Mode"
        dark
        value={mode}
        onChange={setMode}
        options={[
          { value: "free", label: "Free time" },
          { value: "schedule", label: "Appointments" },
        ]}
        className="[&>button]:py-2"
      />

      {/* Day / week on the left, the color key on the right. */}
      <div className="flex items-center gap-3">
        <Segmented
          label="View"
          dark
          value={view.type}
          onChange={(type) => api()?.changeView(type)}
          options={[
            { value: "timeGridWeek", label: "Week" },
            { value: "timeGridDay", label: "Day" },
          ]}
        />
        <Legend hasPartner={Boolean(data?.partner)} partnerName={data?.partner?.name} />
      </div>

      {/* Which dates, and moving between them. */}
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold">{view.title}</h2>
        <div className="ms-auto flex items-center gap-1">
          <button type="button" className={toolBtn} onClick={() => api()?.today()}>Today</button>
          <button type="button" className={`${toolBtn} w-9`} aria-label="Previous" onClick={() => api()?.prev()}>‹</button>
          <button type="button" className={`${toolBtn} w-9`} aria-label="Next" onClick={() => api()?.next()}>›</button>
        </div>
      </div>

      {mounted && (
        <div className={`sd-calendar ${mode === "free" ? "sd-mode-free" : ""}`}>
          <FullCalendar
            ref={calendarRef}
            plugins={[timeGridPlugin, interactionPlugin, luxonPlugin]}
            initialView="timeGridWeek"
            headerToolbar={false}
            dayHeaderContent={(arg: DayHeaderContentArg) => {
              const fmt = (d: Date, f: Parameters<typeof arg.view.calendar.formatDate>[1]) =>
                arg.view.calendar.formatDate(d, f);
              const isDay = arg.view.type === "timeGridDay";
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
                    {fmt(arg.date, { day: "numeric" })}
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
            editable={mode === "schedule"}
            events={events}
            datesSet={(info: DatesSetArg) => {
              // Same value -> keep the old object, so React doesn't redraw (that would loop).
              setView((v) =>
                v.title === info.view.title && v.type === info.view.type
                  ? v
                  : { title: info.view.title, type: info.view.type as ViewType },
              );
              // FullCalendar repeats this on every redraw: reload only when the dates really changed.
              const r = range.current;
              if (r && r.start === info.startStr && r.end === info.endStr) return;
              range.current = { start: info.startStr, end: info.endStr };
              reload();
            }}
            dateClick={(info: DateClickArg) => {
              if (!data) return;
              const end = addMinutes(info.dateStr, settings.newItemDurationMin);
              if (mode === "free") tapFree(info.dateStr, end, true);
              else tapRange(info.dateStr, end);
            }}
            select={(info: DateSelectArg) => {
              info.view.calendar.unselect();
              if (!data) return;
              if (mode === "free") tapFree(info.startStr, info.endStr, false);
              else tapRange(info.startStr, info.endStr);
            }}
            eventClick={(info: EventClickArg) => {
              const id = info.event.extendedProps.appointmentId as string | undefined;
              if (id && mode === "schedule") setOpen({ type: "appointment", id });
            }}
            eventDrop={onMoved}
            eventResize={onMoved}
            eventContent={(arg: EventContentArg) =>
              arg.event.display === "background" ? (
                // Free-time stripes: a small label at the top, only where there is one ("<partner> is free").
                arg.event.title ? (
                  <div className="truncate px-1 pt-0.5 text-[11px] text-zinc-600 dark:text-zinc-300">{arg.event.title}</div>
                ) : null
              ) : (
                <div className="overflow-hidden px-1 py-0.5 text-xs leading-snug [&>div]:truncate">
                  <div className="font-medium">{arg.event.title}</div>
                  <div className="opacity-90">{arg.timeText}</div>
                  <div className="opacity-80">{arg.event.extendedProps.subtitle as string}</div>
                </div>
              )
            }
          />
        </div>
      )}

      {/* The + button: adds whatever the mode is about. */}
      <button
        type="button"
        aria-label={mode === "free" ? "New free time" : "New appointment"}
        disabled={!data}
        onClick={mode === "free" ? addFreeTime : addAppointment}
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
          isPrivate={open.isPrivate}
          local={local}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      )}
      {open?.type === "notFree" && (
        <NotFreeDialog
          partnerName={data?.partner?.name ?? null}
          partnerFree={partnerFreeAt(open.start, open.end)}
          busy={working}
          onBookPrivate={() => setOpen({ type: "book", start: open.start, end: open.end, isPrivate: true })}
          onBookWithPartner={() => bookWithPartner(open.start, open.end)}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.type === "info" && <InfoDialog title={open.title} message={open.message} onClose={() => setOpen(null)} />}
      {open?.type === "free" && (
        <FreeTimeDialog
          settings={settings}
          mode={open.mode}
          start={open.start}
          end={open.end}
          myFree={myFree}
          onAlreadyFree={() => setOpen({ type: "info", title: "Already free", message: "You're already free at this time." })}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      )}
      {appointment && data && (
        <AppointmentDialog
          settings={settings}
          appointment={appointment}
          me={data.me}
          partner={data.partner}
          local={local}
          onClose={() => setOpen(null)}
          onDone={done}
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

function Legend({ hasPartner, partnerName }: { hasPartner: boolean; partnerName?: string }) {
  const items = hasPartner
    ? [
        { cls: "sd-free-mine", label: "Me free" },
        { cls: "sd-free-partner", label: `${partnerName ?? "Partner"} free` },
        { cls: "sd-free-both", label: "Both free" },
      ]
    : [{ cls: "sd-free-mine", label: "Free" }];
  return (
    <ul className="ms-auto flex flex-col items-start gap-1 text-xs" aria-label="Colors">
      {items.map((i) => (
        <li key={i.cls} className="flex items-center gap-1">
          <span className={`sd-dot inline-block h-3 w-3 rounded-full ${i.cls}`} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
