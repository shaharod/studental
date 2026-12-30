"use client";
/**
 * Home, top card: this week's seven days; tap a day to see its appointments below (my patients' names
 * come from this device; patients I assist show their code). Today is a filled circle, the tapped day a
 * light one. Finished appointments are grey. With nothing today, the next appointment.
 * An appointment opens the calendar on its day.
 * Reloads when the app comes back to the front, every calendar.refreshSec, and when the day changes.
 */
import { DateTime } from "luxon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useConnection } from "@/components/offline/connection";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { ROW_PRESS } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronRightIcon } from "@/components/ui/icons";
import { APP_ROUTES, calendarFocusFromHome } from "@/lib/app-routes";
import { formatDay } from "@/lib/calendar/time";
import type { ActionResult, CalendarData, CalendarSettings } from "@/lib/calendar/types";
import { itemsOfDay, localDay, myItems, nextAfterToday, weekDays, type HomeItem } from "@/lib/home/today";
import { useT } from "@/lib/i18n/client";

type Local = ReturnType<typeof useLocalPatients>;

export function WeekSection({
  result,
  now: serverNow,
  settings,
  userId,
  clockTickSec,
}: {
  result: ActionResult<CalendarData>;
  /** When the server made the page. */
  now: string;
  settings: CalendarSettings;
  userId: string;
  clockTickSec: number;
}) {
  const t = useT();
  const local = useLocalPatients(settings, userId);
  const { timeZone, formatLocale, weekStart, refreshSec } = settings;
  const now = useHomeClock(serverNow, timeZone, clockTickSec, refreshSec);
  const today = localDay(now, timeZone);
  const days = weekDays(now, timeZone, weekStart);
  /** The tapped day; null = today (so a new day moves along by itself). */
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && days.includes(picked) ? picked : today;
  const noon = (d: string) => DateTime.fromISO(`${d}T12:00`, { zone: timeZone });
  const nameOf = (d: string) => (d === today ? t.home.today : formatDay(noon(d).toISO()!, now.toISOString(), timeZone, formatLocale));
  const letter = new Intl.DateTimeFormat(formatLocale, { weekday: "narrow", timeZone });

  return (
    <section aria-labelledby="home-week">
      <Card className="flex flex-col gap-2.5 px-4 pt-3 pb-3.5 lg:gap-3.5 lg:px-5 lg:py-4.5">
        <div className="hidden items-baseline justify-between gap-3 lg:flex">
          <h2 className="text-section text-ink">{t.home.thisWeek}</h2>
          <OpenCalendar />
        </div>
        <div role="group" aria-label={t.home.thisWeek} className="grid grid-cols-7">
          {days.map((d) => {
            const isToday = d === today;
            const chosen = d === day;
            return (
              <button
                key={d}
                type="button"
                aria-label={isToday ? `${t.home.today}, ${formatDay(noon(d).toISO()!, now.toISOString(), timeZone, formatLocale)}` : nameOf(d)}
                aria-current={isToday ? "date" : undefined}
                aria-pressed={chosen}
                onClick={() => setPicked(isToday ? null : d)}
                className={`${ROW_PRESS} flex flex-col items-center gap-1 rounded-xl py-0.5 text-ink lg:gap-1.5 lg:py-1`}
              >
                <span className="text-[0.6875rem] leading-tight text-ink-2 lg:text-caption lg:font-semibold">{letter.format(noon(d).toJSDate())}</span>
                <span
                  className={`flex h-8.5 w-8.5 items-center justify-center rounded-full text-subhead tabular-nums lg:h-9.5 lg:w-9.5 lg:text-body ${
                    isToday ? "bg-today font-semibold text-today-text" : chosen ? "bg-accent-tint font-semibold text-link" : ""
                  }`}
                >
                  {noon(d).day}
                </span>
              </button>
            );
          })}
        </div>
        <div aria-hidden className="h-[0.5px] bg-separator" />
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="home-week" className="text-headline text-ink lg:text-footnote lg:font-semibold lg:tracking-wide lg:text-ink-2 lg:uppercase">
            {nameOf(day)}
          </h3>
          <span className="lg:hidden">
            <OpenCalendar />
          </span>
        </div>
        {!result.ok ? (
          <p role="alert" className="text-subhead text-ink">{result.error}</p>
        ) : (
          <DayList items={myItems(result.data)} day={day} isToday={day === today} now={now} local={local} settings={settings} />
        )}
      </Card>
    </section>
  );
}

function OpenCalendar() {
  const t = useT();
  return (
    <Link href={APP_ROUTES.calendar} className="sd-press flex items-center gap-0.5 rounded-lg text-subhead text-link [--sd-press-bg:transparent] [--sd-press-ink:var(--sd-link)] active:shadow-none!">
      <span className="sd-press-text">{t.home.openCalendar}</span>
      <span aria-hidden className="sd-flip-rtl flex">
        <ChevronRightIcon size={14} />
      </span>
    </Link>
  );
}

function DayList({ items, day, isToday, now, local, settings }: { items: HomeItem[]; day: string; isToday: boolean; now: Date; local: Local; settings: CalendarSettings }) {
  const t = useT();
  const { timeZone, formatLocale } = settings;
  const ofDay = itemsOfDay(items, day, timeZone);
  if (ofDay.length > 0) {
    return (
      <ul className="flex flex-col gap-2.5 lg:gap-0">
        {ofDay.map((item) => (
          <Row key={item.id} item={item} local={local} timeZone={timeZone} done={Date.parse(item.end) <= now.getTime()} />
        ))}
      </ul>
    );
  }
  const next = isToday ? nextAfterToday(items, now, timeZone) : null;
  return (
    <>
      <p className="py-1 text-subhead text-ink-2">{isToday ? t.home.noAppointments : t.home.noAppointmentsDay}</p>
      {next && (
        <>
          <h4 className="text-footnote font-semibold text-ink-2">
            {t.home.next(formatDay(next.start, now.toISOString(), timeZone, formatLocale))}
          </h4>
          <ul>
            <Row item={next} local={local} timeZone={timeZone} done={false} />
          </ul>
        </>
      )}
    </>
  );
}

/** The bar of a row, like the calendar's blocks: filled = I'm the main, outlined = I'm assisting.
 *  Styled inline, not in globals.css: the iPhone showed globals.css-styled squares blank. */
const BAR: CSSProperties = { display: "block", flex: "none", width: 4, minHeight: 36, alignSelf: "stretch", borderRadius: 2, boxSizing: "border-box" };

function Row({ item, local, timeZone, done }: { item: HomeItem; local: Local; timeZone: string; done: boolean }) {
  const t = useT();
  const saved = item.myPatient && item.patientId ? local.byId.get(item.patientId) : undefined;
  const loading = item.myPatient && !(local.ready || local.unavailable);
  const isMain = item.myRole === "main";
  // Finished: grey text (still easy to read) and a faded bar.
  const strong = done ? "text-ink-2" : "text-ink";
  const with_ = item.partnerName ? (isMain ? t.home.withPartner(item.partnerName) : t.home.assistingPartner(item.partnerName)) : isMain ? "" : t.home.assisting;
  return (
    <li className="lg:border-separator lg:[&+&]:border-t-[0.5px]">
      <Link
        href={calendarFocusFromHome(item.id, item.start)}
        data-done={done || undefined}
        className={`${ROW_PRESS} -mx-2 flex items-center gap-3 rounded-xl px-2 text-ink lg:gap-3.5 lg:py-3`}
      >
        <span
          aria-hidden
          className="lg:order-2"
          style={{ ...BAR, ...(isMain ? { background: "var(--sd-appt)" } : { border: "1.5px solid var(--sd-appt)" }), opacity: done ? 0.4 : 1 }}
        />
        <span className={`w-11 shrink-0 text-footnote text-ink-2 tabular-nums lg:order-1 lg:w-13 lg:text-subhead lg:font-semibold ${done ? "" : "lg:text-ink"}`}>
          {DateTime.fromISO(item.start, { zone: timeZone }).toFormat("HH:mm")}
        </span>
        <span className="sd-press-text sd-press-start flex min-w-0 flex-1 flex-col lg:order-3 lg:gap-0.5">
          <span className={`truncate text-subhead lg:text-body lg:font-semibold ${strong}`}>
            <bdi>{item.title ?? t.home.noProcedure}</bdi>
            {item.kind === "patient" && (
              <>
                {" · "}
                {loading ? "" : saved?.name ? <bdi>{saved.name}</bdi> : <bdi dir="ltr">{item.patientCode}</bdi>}
              </>
            )}
          </span>
          {with_ ? <span className="truncate text-footnote text-ink-2 lg:text-sm">{with_}</span> : <span className="sr-only">{t.home.main}</span>}
        </span>
        <span aria-hidden className="sd-flip-rtl order-4 hidden text-ink-3 lg:flex">
          <ChevronRightIcon size={16} />
        </span>
      </Link>
    </li>
  );
}

/** The time now (the server's until the browser takes over, so the first drawing matches), and the reloads. */
function useHomeClock(serverNow: string, timeZone: string, clockTickSec: number, refreshSec: number): Date {
  const router = useRouter();
  const [now, setNow] = useState(() => new Date(serverNow));

  // Offline: no reloads (a reload that can't reach the server makes Next load the whole saved page
  // again, closing whatever is open, e.g. the inbox mid-Approve). Back online reloads by itself.
  const { online } = useConnection();
  const onlineRef = useRef(online);
  useEffect(() => {
    onlineRef.current = online;
  }, [online]);

  // Clock: grey out finished appointments; on a new day, load the new day's.
  const shownDay = useRef(localDay(serverNow, timeZone));
  useEffect(() => {
    const tick = () => {
      const time = new Date();
      setNow(time);
      const day = localDay(time, timeZone);
      if (day !== shownDay.current && onlineRef.current) {
        shownDay.current = day;
        router.refresh();
      }
    };
    tick();
    const id = setInterval(tick, clockTickSec * 1000);
    return () => clearInterval(id);
  }, [clockTickSec, timeZone, router]);

  // Pick up my partner's changes: when the app comes back, and every refreshSec.
  useEffect(() => {
    if (!online) return;
    const reload = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", reload);
    const id = setInterval(reload, refreshSec * 1000);
    return () => {
      document.removeEventListener("visibilitychange", reload);
      clearInterval(id);
    };
  }, [refreshSec, router, online]);
  return now;
}
