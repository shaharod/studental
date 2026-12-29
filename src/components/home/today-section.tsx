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
import { buttonClass, iconButtonClass } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { ChevronRightIcon } from "@/components/ui/icons";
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
  const { timeZone, refreshSec } = settings;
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

  // The date is in the page title above; the header says how many there are today.
  const count = result.ok ? splitToday(result.data, now, timeZone).today.length : 0;

  return (
    <section aria-labelledby="home-today">
      <SectionHeader
        title={<span id="home-today">Today</span>}
        action={count > 0 && <span className="text-subhead text-ink-2">{count === 1 ? "1 appointment" : `${count} appointments`}</span>}
      />
      {!result.ok ? (
        <Card className="p-4">
          <p role="alert" className="text-subhead">{result.error}</p>
        </Card>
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
      <Card>
        <p className="px-4 pt-3.5 pb-1 text-body text-ink-2">No appointments today.</p>
        {next ? (
          <>
            <h3 className="px-4 pt-2 text-footnote font-semibold tracking-wide text-ink-2 uppercase">
              Next: {formatDay(next.start, now.toISOString(), timeZone, formatLocale)}
            </h3>
            <ul className="flex flex-col">
              <Row item={next} local={local} settings={settings} state="upcoming" />
            </ul>
          </>
        ) : (
          <div className="px-4 pt-2 pb-4">
            <Link href={APP_ROUTES.calendar} className={buttonClass("tinted", "small")}>Open the Calendar</Link>
          </div>
        )}
      </Card>
    );
  }

  const line = nowLineIndex(today, now);
  const nowMs = now.getTime();
  return (
    <Card>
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
    </Card>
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

/** A thin red line with the time, between the appointments that are over and the ones still to come. */
function NowLine({ now, timeZone }: { now: Date; timeZone: string }) {
  return (
    <li aria-label="Now" className="flex items-center gap-2 px-4 py-0.5 text-caption font-semibold text-now tabular-nums">
      <span>{DateTime.fromJSDate(now, { zone: timeZone }).toFormat("HH:mm")}</span>
      <span aria-hidden className="h-[1.5px] flex-1 bg-now" />
    </li>
  );
}

/** The bar at the start of a row, like the calendar's blocks: filled = I'm the main, outlined = I'm assisting.
 *  Styled inline, not in globals.css: the iPhone showed globals.css-styled squares blank. */
const BAR: CSSProperties = { display: "block", flex: "none", width: 4, alignSelf: "stretch", borderRadius: 2 };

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
  const bar: CSSProperties =
    item.myRole === "main"
      ? { ...BAR, background: "var(--sd-appt)" }
      : { ...BAR, border: "1.5px solid var(--sd-appt)" };

  const who =
    item.kind === "personal" ? (
      <span>{procedure}</span>
    ) : loading ? (
      <span>&nbsp;</span>
    ) : saved?.name ? (
      <span>{saved.name}</span>
    ) : (
      <span className="font-mono" dir="ltr">{item.patientCode}</span>
    );

  // Finished ones fade (the whole row, bar included), like the mockup.
  const body = (
    <span className={`flex min-w-0 flex-1 items-stretch gap-3 ${state === "done" ? "opacity-50" : ""}`}>
      <span style={bar} aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-headline text-ink">{who}</span>
        <span className="text-subhead text-ink-2">
          <span className="tabular-nums" dir="ltr">{time(item.start)}–{time(item.end)}</span>
          {state === "now" && <span className="font-semibold text-now"> · Now</span>}
          {item.kind === "patient" && ` · ${procedure}`}
        </span>
        <span className="text-subhead text-ink-2">
          {role}
          {partner}
        </span>
      </span>
    </span>
  );

  // My own patient opens their page; patients I assist and personal events have none.
  const href = item.myPatient && item.patientCode ? patientRoute(item.patientCode, BACK_FROM.home) : null;
  return (
    <li className="relative flex items-center gap-2 px-4 [&:has(+li[aria-label=Now])]:after:hidden after:absolute after:start-4 after:end-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden">
      {href ? (
        <Link href={href} className="flex min-w-0 flex-1 items-center gap-2 py-3">
          {body}
          <span aria-hidden className="sd-flip-rtl text-ink-3">
            <ChevronRightIcon size={16} />
          </span>
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2 py-3">{body}</div>
      )}
      {saved?.phone && (
        <a href={`tel:${saved.phone}`} aria-label={`Call ${saved.name ?? item.patientCode}`} className={iconButtonClass("tinted")}>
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
