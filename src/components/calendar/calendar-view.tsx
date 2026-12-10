"use client";
/**
 * The calendar screen (day / week), drawn by FullCalendar.
 *
 *  - Background stripes: my free time, my partner's free time, and both free.
 *  - Blocks on top: appointments (the patient's name if it's on this device, otherwise the code).
 *  - No modes: "+ Appointment" and "+ Free time" buttons, and tapping an empty time books.
 *    Booking needs my free time; without it a message offers to set free time instead.
 *  - Drag an appointment to move it; drag its bottom edge to resize. On a phone: hold, then drag.
 * The data is reloaded every few seconds-to-minutes (config) to show the partner's changes.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin, { type DateClickArg, type EventResizeDoneArg } from "@fullcalendar/interaction";
import luxonPlugin from "@fullcalendar/luxon3";
import heLocale from "@fullcalendar/core/locales/he";
import type { DateSelectArg, DatesSetArg, EventClickArg, EventContentArg, EventDropArg } from "@fullcalendar/core";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { Button } from "@/components/ui/dialog";
import { buildEvents } from "@/lib/calendar/events";
import { overlapsAny, pickFreeBlock, type Span } from "@/lib/calendar/free-time";
import { addMinutes, fromLocalParts, nextGridTime, toLocalParts } from "@/lib/calendar/time";
import type { CalendarData, CalendarSettings } from "@/lib/calendar/types";
import { fetchCalendar, moveAppointment } from "@/server/calendar/actions";
import { AppointmentDialog } from "./appointment-dialog";
import { BookingDialog } from "./booking-dialog";
import { FreeTimeDialog } from "./free-time-dialog";
import { NeedFreeTimeDialog } from "./need-free-time-dialog";

type Open =
  | { type: "book"; start: string; end: string }
  | { type: "free"; start: string; end: string }
  | { type: "needFree"; message: string; start: string; end: string }
  | { type: "appointment"; id: string }
  | null;
type Toast = { kind: "ok" | "error"; text: string } | null;

export function CalendarView({ settings, userId }: { settings: CalendarSettings; userId: string }) {
  const local = useLocalPatients(settings.localDbName, userId);
  const [data, setData] = useState<CalendarData | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<Toast>(null);
  const range = useRef<{ start: string; end: string } | null>(null);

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

  const events = useMemo(() => (data ? buildEvents(data, local.names) : []), [data, local.names]);

  const done = (text: string) => {
    setOpen(null);
    setToast({ kind: "ok", text });
    reload();
  };

  /** My own free-time blocks in the loaded dates, as numbers (ms). */
  const myFree: Span[] = useMemo(
    () =>
      (data?.availability ?? [])
        .filter((b) => b.userId === data?.me.id)
        .map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) })),
    [data],
  );

  /** A sensible start for a new item: now (on the grid) if it's in view, else the first shown day. */
  function defaultStart(): string {
    const now = nextGridTime(new Date(), settings.timeZone, settings.gridMin);
    const r = range.current;
    if (!r || (Date.parse(now) >= Date.parse(r.start) && Date.parse(now) < Date.parse(r.end))) return now;
    return fromLocalParts(toLocalParts(r.start, settings.timeZone).date, settings.dayStart, settings.timeZone) ?? now;
  }

  /** "+ Appointment": possible only if I have some free time in the dates shown. */
  function addAppointment() {
    const block = pickFreeBlock(myFree, Date.now());
    if (!block) {
      const start = defaultStart();
      const end = addMinutes(start, settings.defaultDurationMin);
      return setOpen({ type: "needFree", message: "Make free time in order to schedule an appointment.", start, end });
    }
    const start =
      block.start >= Date.now()
        ? new Date(block.start).toISOString()
        : nextGridTime(new Date(), settings.timeZone, settings.gridMin);
    setOpen({ type: "book", start, end: addMinutes(start, settings.defaultDurationMin) });
  }

  /** Tapping (or dragging over) an empty time: book there if I'm free, else explain. */
  function tapRange(start: string, end: string) {
    if (overlapsAny(myFree, { start: Date.parse(start), end: Date.parse(end) })) {
      return setOpen({ type: "book", start, end });
    }
    setOpen({
      type: "needFree",
      message: "You're not free at this time. Make free time in order to schedule an appointment.",
      start,
      end,
    });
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
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Legend hasPartner={Boolean(data?.partner)} partnerName={data?.partner?.name} />
        <div className="ms-auto flex gap-2">
          <Button
            className="py-1.5 text-sm"
            onClick={() => {
              const start = defaultStart();
              setOpen({ type: "free", start, end: addMinutes(start, settings.defaultDurationMin) });
            }}
          >
            + Free time
          </Button>
          <Button variant="primary" className="py-1.5 text-sm" disabled={!data} onClick={addAppointment}>
            + Appointment
          </Button>
        </div>
      </div>

      {mounted && (
        <div className="sd-calendar">
          <FullCalendar
            plugins={[timeGridPlugin, interactionPlugin, luxonPlugin]}
            initialView={window.innerWidth < settings.dayViewBelowPx ? "timeGridDay" : "timeGridWeek"}
            headerToolbar={{ start: "prev,next today", center: "title", end: "timeGridDay,timeGridWeek" }}
            timeZone={settings.timeZone}
            locales={[heLocale]}
            locale={settings.locale}
            direction={settings.locale === "he" ? "rtl" : "ltr"}
            firstDay={settings.weekStart}
            slotMinTime={settings.dayStart}
            slotMaxTime={settings.dayEnd}
            snapDuration={{ minutes: settings.gridMin }}
            allDaySlot={false}
            nowIndicator
            height="auto"
            selectable
            selectMirror
            selectMinDistance={5}
            longPressDelay={settings.longPressMs}
            editable
            events={events}
            datesSet={(info: DatesSetArg) => {
              // FullCalendar repeats this on every redraw: reload only when the dates really changed.
              const r = range.current;
              if (r && r.start === info.startStr && r.end === info.endStr) return;
              range.current = { start: info.startStr, end: info.endStr };
              reload();
            }}
            dateClick={(info: DateClickArg) =>
              data && tapRange(info.dateStr, addMinutes(info.dateStr, settings.defaultDurationMin))
            }
            select={(info: DateSelectArg) => {
              info.view.calendar.unselect();
              if (data) tapRange(info.startStr, info.endStr);
            }}
            eventClick={(info: EventClickArg) => {
              const id = info.event.extendedProps.appointmentId as string | undefined;
              if (id) setOpen({ type: "appointment", id });
            }}
            eventDrop={onMoved}
            eventResize={onMoved}
            eventContent={(arg: EventContentArg) =>
              arg.event.display === "background" ? null : (
                <div className="overflow-hidden px-1 text-xs leading-tight">
                  <div className="font-semibold">{arg.event.title}</div>
                  <div>{arg.timeText}</div>
                  <div className="opacity-80">{arg.event.extendedProps.subtitle as string}</div>
                </div>
              )
            }
          />
        </div>
      )}

      {toast && (
        <div className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-md">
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
          local={local}
          onClose={() => setOpen(null)}
          onDone={done}
        />
      )}
      {open?.type === "needFree" && (
        <NeedFreeTimeDialog
          message={open.message}
          onClose={() => setOpen(null)}
          onSetFreeTime={() => setOpen({ type: "free", start: open.start, end: open.end })}
        />
      )}
      {open?.type === "free" && (
        <FreeTimeDialog settings={settings} start={open.start} end={open.end} onClose={() => setOpen(null)} onDone={done} />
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

function Legend({ hasPartner, partnerName }: { hasPartner: boolean; partnerName?: string }) {
  const items = hasPartner
    ? [
        { cls: "sd-free-mine", label: "Me free" },
        { cls: "sd-free-partner", label: `${partnerName ?? "Partner"} free` },
        { cls: "sd-free-both", label: "Both free" },
      ]
    : [{ cls: "sd-free-mine", label: "Free" }];
  return (
    <ul className="flex flex-wrap gap-3 text-xs" aria-label="Colors">
      {items.map((i) => (
        <li key={i.cls} className="flex items-center gap-1">
          <span className={`inline-block h-3 w-3 rounded-sm ${i.cls}`} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
