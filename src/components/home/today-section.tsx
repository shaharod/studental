"use client";
/**
 * Home screen, top part: today's appointments in time order (my patients' names and phones
 * come from this device; patients I assist show their code), a "now" line, finished ones in
 * grey. With nothing today, the next appointment. Reloads when the app comes back to the
 * front, every calendar.refreshSec, and when the day changes.
 */
import { DateTime } from "luxon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useLocalPatients } from "@/components/patients/use-local-patients";
import { useConnection } from "@/components/offline/connection";
import { APP_ROUTES, BACK_FROM, patientRoute } from "@/lib/app-routes";
import { formatDay } from "@/lib/calendar/time";
import type { ActionResult, CalendarData, CalendarSettings } from "@/lib/calendar/types";
import { nowLineIndex, splitToday, type TodayItem } from "@/lib/home/today";

type Local = ReturnType<typeof useLocalPatients>;

export function TodaySection({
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
  const router = useRouter();
  const local = useLocalPatients(settings, userId);
  const { timeZone, formatLocale, refreshSec } = settings;
  // The server's time until the browser takes over (so the first drawing matches the server's).
  const [now, setNow] = useState(() => new Date(serverNow));

  // Offline: no reloads (a reload that can't reach the server makes Next load the whole saved page
  // again, closing whatever is open, e.g. the inbox mid-Approve). Back online reloads by itself.
  const { online } = useConnection();
  const onlineRef = useRef(online);
  useEffect(() => {
    onlineRef.current = online;
  }, [online]);

  // Clock: move the "now" line; on a new day, load the new day's appointments.
  const shownDay = useRef(DateTime.fromISO(serverNow, { zone: timeZone }).toISODate());
  useEffect(() => {
    const tick = () => {
      const t = new Date();
      setNow(t);
      const day = DateTime.fromJSDate(t, { zone: timeZone }).toISODate();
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

  const todayLabel = DateTime.fromJSDate(now, { zone: timeZone }).setLocale(formatLocale).toFormat("ccc d LLL");

  return (
    <section className="flex flex-col gap-2" aria-labelledby="home-today">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="home-today" className="text-lg font-semibold">Today</h2>
        <span className="text-sm text-zinc-500 dark:text-zinc-400">{todayLabel}</span>
      </div>
      {!result.ok ? (
        <p role="alert" className="text-sm">{result.error}</p>
      ) : (
        <TodayList data={result.data} now={now} local={local} settings={settings} />
      )}
    </section>
  );
}

function TodayList({ data, now, local, settings }: { data: CalendarData; now: Date; local: Local; settings: CalendarSettings }) {
  const { timeZone, formatLocale } = settings;
  const { today, next } = splitToday(data, now, timeZone);

  if (today.length === 0) {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-zinc-600 dark:text-zinc-400">No appointments today.</p>
        {next ? (
          <>
            <h3 className="mt-2 font-semibold">Next: {formatDay(next.start, now.toISOString(), timeZone, formatLocale)}</h3>
            <ul className="flex flex-col">
              <Row item={next} local={local} settings={settings} state="upcoming" />
            </ul>
          </>
        ) : (
          <Link href={APP_ROUTES.calendar} className="self-start font-medium underline">Open the Calendar</Link>
        )}
      </div>
    );
  }

  const line = nowLineIndex(today, now);
  const nowMs = now.getTime();
  return (
    <ul className="flex flex-col">
      {today.map((item, i) => (
        <RowWithLine key={item.id} showLine={line === i} now={now} timeZone={timeZone}>
          <Row
            item={item}
            local={local}
            settings={settings}
            state={Date.parse(item.end) <= nowMs ? "done" : Date.parse(item.start) <= nowMs ? "now" : "upcoming"}
          />
        </RowWithLine>
      ))}
      {line === today.length && <NowLine now={now} timeZone={timeZone} />}
    </ul>
  );
}

function RowWithLine({ showLine, now, timeZone, children }: { showLine: boolean; now: Date; timeZone: string; children: React.ReactNode }) {
  return (
    <>
      {showLine && <NowLine now={now} timeZone={timeZone} />}
      {children}
    </>
  );
}

/** A thin line with the time, between the appointments that are over and the ones still to come. */
function NowLine({ now, timeZone }: { now: Date; timeZone: string }) {
  return (
    <li aria-label="Now" className="flex items-center gap-2 py-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
      <span>Now {DateTime.fromJSDate(now, { zone: timeZone }).toFormat("HH:mm")}</span>
      <span aria-hidden className="h-px flex-1 bg-zinc-400 dark:bg-zinc-500" />
    </li>
  );
}

/** Small square like the calendar's blocks: filled = I'm the main, outlined = I'm assisting.
 *  Styled inline, not in globals.css: the iPhone showed globals.css-styled squares blank. */
const SQUARE: CSSProperties = { display: "inline-block", flex: "none", width: 10, height: 10, borderRadius: 2 };

function Row({
  item,
  local,
  settings,
  state,
}: {
  item: TodayItem;
  local: Local;
  settings: CalendarSettings;
  state: "done" | "now" | "upcoming";
}) {
  const { timeZone } = settings;
  const time = (iso: string) => DateTime.fromISO(iso, { zone: timeZone }).toFormat("HH:mm");
  const saved = item.myPatient && item.patientId ? local.byId.get(item.patientId) : undefined;
  const loading = item.myPatient && !(local.ready || local.unavailable);
  const procedure = item.title ?? "No procedure";
  const role = item.myRole === "main" ? "Main" : "Assisting";
  const partner = item.partnerName ? ` · ${item.partnerName} ${item.myRole === "main" ? "assisting" : "as main"}` : "";
  const square: CSSProperties =
    item.myRole === "main"
      ? { ...SQUARE, background: "var(--sd-appt)" }
      : { ...SQUARE, border: "1.5px solid var(--sd-appt)" };

  const who =
    item.kind === "personal" ? (
      <span className="font-medium">{procedure}</span>
    ) : loading ? (
      <span className="font-medium">&nbsp;</span>
    ) : saved?.name ? (
      <span className="font-medium">{saved.name}</span>
    ) : (
      <span className="font-mono font-medium" dir="ltr">{item.patientCode}</span>
    );

  const body = (
    <span className={`flex min-w-0 flex-1 items-start gap-3 ${state === "done" ? "text-zinc-400 dark:text-zinc-500" : ""}`}>
      <span className="w-[5.5rem] flex-none tabular-nums" dir="ltr">
        {time(item.start)}–{time(item.end)}
        {state === "now" && <span className="block text-xs font-semibold">Now</span>}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {who}
        <span className={`flex items-center gap-1.5 ${state === "done" ? "" : "text-zinc-600 dark:text-zinc-400"}`}>
          <span style={square} aria-hidden />
          <span className="min-w-0">
            {item.kind === "patient" && `${procedure} · `}
            {role}
            {partner}
          </span>
        </span>
      </span>
    </span>
  );

  // My own patient opens their page; patients I assist and personal events have none.
  const href = item.myPatient && item.patientCode ? patientRoute(item.patientCode, BACK_FROM.home) : null;
  return (
    <li className="relative flex items-center gap-2 text-sm after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700">
      {href ? (
        <Link href={href} className="flex min-w-0 flex-1 items-center gap-2 py-2.5">
          {body}
          <span aria-hidden className="text-xl text-zinc-400 dark:text-zinc-500">›</span>
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2 py-2.5">{body}</div>
      )}
      {saved?.phone && (
        <a
          href={`tel:${saved.phone}`}
          aria-label={`Call ${saved.name ?? item.patientCode}`}
          className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-zinc-300 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
        >
          <PhoneIcon />
        </a>
      )}
    </li>
  );
}

function PhoneIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}
