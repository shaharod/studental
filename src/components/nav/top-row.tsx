"use client";
/**
 * The header of the tab pages (redesign 2): one row with the page's title at the start, and on phones the
 * Inbox and my initials (the account menu) at the end. In Hebrew the two ends swap by themselves.
 *  - Home: the date in small letters above the greeting, with its little drawing (sunrise, sun, moon, moon + stars).
 *    Scrolled down on a phone: a slim glass bar with the same greeting stays at the top.
 *  - Calendar: the month on the screen (header-title.tsx). Patients, Courses: the page's name.
 *  - A page under a tab (one patient, one course): the round back button instead of a title.
 * Computers: the Inbox and the account are in the sidebar, and Calendar, Patients and Courses show their
 * title inside the page (next to their own buttons), so there this row is only on Home and on inner pages.
 *
 * Back target: the tab's own page ("My Patients", "Courses"), or Home when the page was opened from
 * Home (?from=home, BACK_FROM).
 */
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AccountMenu } from "@/components/account-menu";
import { isInnerPage, tabIndex } from "@/components/app-nav";
import { InboxButton } from "@/components/home/requests-inbox";
import { useCurrentHeaderTitle } from "@/components/nav/header-title";
import { BackButton } from "@/components/ui/button";
import { FitLine } from "@/components/ui/fit-line";
import { Icon } from "@/components/ui/icons";
import { APP_ROUTES, BACK_FROM } from "@/lib/app-routes";
import { dayPart, hourIn, type GreetingHours } from "@/lib/greeting";
import { useFormatLocale, useT } from "@/lib/i18n/client";
import { formatAs } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/types";

const TAB_PAGES = [
  { href: APP_ROUTES.home, label: "home" },
  { href: APP_ROUTES.calendar, label: "calendar" },
  { href: APP_ROUTES.patients, label: "patients" },
  { href: APP_ROUTES.courses, label: "courses" },
] as const;

/** r2:screens-b. A patient's page has the list next to it on computers: no back button there. */
const PATIENTS_TAB = TAB_PAGES.findIndex((p) => p.href === APP_ROUTES.patients);

export type HeaderClock = {
  /** The time when the server drew the page (ISO): the first drawing must be the same in the browser. */
  now: string;
  timeZone: string;
  greetingHours: GreetingHours;
  /** Look at the clock again this often (s), so an open app doesn't say "Good Morning" at noon. */
  tickSec: number;
};

export function TopRow({
  name,
  initials,
  iconSize,
  badgeMax,
  locales,
  clock,
}: {
  name: string;
  initials: string;
  iconSize: number;
  badgeMax: number;
  /** The app's languages (config i18n.locales), for the Account menu's language switch. */
  locales: Locale[];
  clock: HeaderClock;
}) {
  const path = usePathname();
  const t = useT();
  const fromHome = useSearchParams().get(BACK_FROM.param) === BACK_FROM.home;
  const inner = isInnerPage(path);
  const back = fromHome ? TAB_PAGES[0] : TAB_PAGES[tabIndex(path)];
  const isHome = path === APP_ROUTES.home;
  const { box, passed } = useScrolledPast(isHome);

  return (
    // The outer box keeps the row's place on the page while the row itself is up in the glass bar.
    <div ref={box} className={`sd-topbar-place ${isHome || (inner && tabIndex(path) !== PATIENTS_TAB) ? "" : "lg:hidden"}`}>
      {/* <header>: the page's banner (screen readers and tests find the Inbox button in it). */}
      <header data-scrolled={passed || undefined} className="sd-topbar flex min-h-11 items-end gap-2.5">
        {/* The glass is a layer of its own: on the row itself it would trap the menus that open from it. */}
        <span aria-hidden className="sd-topbar-glass sd-glass" />
        <div className="relative flex min-w-0 flex-1 flex-col">
          {inner && back ? (
            <BackButton href={back.href} label={t.nav.backTo(t.nav.pages[back.label])} />
          ) : isHome ? (
            <Greeting clock={clock} small={passed} />
          ) : (
            <PageName path={path} clock={clock} />
          )}
        </div>
        <div className="relative flex shrink-0 items-center gap-2.5 lg:hidden">
          <InboxButton badgeMax={badgeMax} iconSize={iconSize} />
          <AccountMenu variant="circle" name={name} initials={initials} locales={locales} />
        </div>
      </header>
    </div>
  );
}

/** "TUESDAY, 29 DECEMBER" above "Good Evening" and its drawing. */
function Greeting({ clock, small }: { clock: HeaderClock; small: boolean }) {
  const t = useT();
  const formatLocale = useFormatLocale();
  const now = useClock(clock);
  const part = dayPart(hourIn(now, clock.timeZone), clock.greetingHours);
  return (
    <>
      {!small && (
        <p className="text-footnote font-semibold tracking-wide text-ink-2 uppercase">
          {formatAs("fullDay", now, { formatLocale, timeZone: clock.timeZone })}
        </p>
      )}
      <div className={`flex min-w-0 items-center ${small ? "h-9 gap-1.5" : "gap-2"}`}>
        <FitLine className={small ? "text-headline text-ink" : "text-large-title text-ink"}>{t.home.greeting[part]}</FitLine>
        <Icon name={part} size={small ? 15 : 20} className="mt-0.5 text-ink" />
      </div>
    </>
  );
}

/** Calendar: "December 2026"; My Patients; My Courses. */
function PageName({ path, clock }: { path: string; clock: HeaderClock }) {
  const t = useT();
  const formatLocale = useFormatLocale();
  const set = useCurrentHeaderTitle();
  const tab = TAB_PAGES[tabIndex(path)];
  if (!tab) return null;
  let title = { text: t.nav.pages[tab.label] as string, light: undefined as string | undefined };
  if (tab.label === "calendar") {
    const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(formatLocale, { ...o, timeZone: clock.timeZone }).format(new Date(clock.now));
    title = set ? { text: set.text, light: set.light } : { text: part({ month: "long" }), light: part({ year: "numeric" }) };
  }
  return (
    <FitLine className="self-stretch text-large-title leading-11 text-ink">
      {title.text}
      {title.light && <span className="font-normal text-ink-2"> {title.light}</span>}
    </FitLine>
  );
}

/** False only while the first page is being taken over from the server's drawing (then the time must be the server's). */
let taken = false;

/** The time: the server's at first, then this device's, looked at again every `tickSec`. */
function useClock({ now, tickSec }: HeaderClock): Date {
  const [time, setTime] = useState(() => (taken ? new Date().toISOString() : now));
  useEffect(() => {
    taken = true;
    const look = () => setTime(new Date().toISOString());
    const first = setTimeout(look, 0);
    const timer = setInterval(look, tickSec * 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [tickSec]);
  return new Date(time);
}

/** True once the row's place on the page has scrolled out at the top. */
function useScrolledPast(on: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!on || !el) return;
    const watch = new IntersectionObserver(([e]) => {
      const out = !e.isIntersecting && e.boundingClientRect.bottom <= (e.rootBounds?.top ?? 0) + 1;
      // Keep the row's height on the page: the row itself is about to leave it.
      el.style.minHeight = out ? `${e.boundingClientRect.height}px` : "";
      setPassed(out);
    });
    watch.observe(el);
    return () => {
      watch.disconnect();
      el.style.minHeight = "";
      setPassed(false);
    };
  }, [on]);
  return { box, passed: on && passed };
}
