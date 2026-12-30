"use client";
/**
 * The page links (design pass, 2026-12-29), drawn two ways from one list:
 * - TabBar: phones and tablets, a bar fixed at the bottom with an icon + a short label per tab.
 * - SidebarNav: computers (lg and up), rows in the left sidebar.
 * Only one is visible at a width (the other is display:none, so screen readers and tests find one).
 * The bar is glass (the page shows through it); the current tab is in the main color.
 *
 * Tapping a tab slides the pages (TabSlide): to a tab further on, the new page comes in from the
 * right; further back, from the left (the other way round in Hebrew).
 *
 * Offline (O1): a tab opens with a full page load instead, which the service worker answers with
 * the saved copy right away (the app's own page fetch would wait for a server that isn't there).
 */
import type { MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_ROUTES } from "@/lib/app-routes";
import { prepareTabSlide } from "@/components/tab-slide";
import { useConnection } from "@/components/offline/connection";
import { useT } from "@/lib/i18n/client";
import { Icon, type IconName } from "@/components/ui/icons";

const LINKS = [
  { href: APP_ROUTES.home, label: "home", icon: "home" },
  { href: APP_ROUTES.calendar, label: "calendar", icon: "calendar" },
  // The tab says "Patients" (short); the page's title stays "My Patients".
  { href: APP_ROUTES.patients, label: "patients", icon: "people" },
  { href: APP_ROUTES.courses, label: "courses", icon: "cap" },
] as const satisfies readonly { href: string; label: string; icon: IconName }[];

/** Which tab a page belongs to (a page under a link, e.g. one patient, belongs to that link); -1 = none. */
export function tabIndex(path: string): number {
  return LINKS.findIndex((l) => path === l.href || (l.href !== APP_ROUTES.home && path.startsWith(`${l.href}/`)));
}

/** True on a page under a tab (one patient, one course): it shows a back button instead of the account circle. */
export function isInnerPage(path: string): boolean {
  const i = tabIndex(path);
  return i >= 0 && path !== LINKS[i].href;
}

/** The current tab, and what a tap on tab i does (slide, or a full load while offline). */
function useTabs() {
  const current = tabIndex(usePathname());
  const { online } = useConnection();
  const tapped = (e: MouseEvent, i: number) => {
    // A new-window click (Cmd/Ctrl/Shift) or the current tab: nothing slides.
    if (current < 0 || i === current || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!online) {
      e.preventDefault();
      window.location.assign(LINKS[i].href);
      return;
    }
    prepareTabSlide(i, i > current ? 1 : -1);
  };
  return { current, tapped };
}

/** Phones: the bar at the bottom. `iconSize` from config (nav.tabIconSize). */
export function TabBar({ iconSize }: { iconSize: number }) {
  const { current, tapped } = useTabs();
  const t = useT();
  return (
    <nav
      aria-label={t.nav.mainNav}
      className="sd-tabbar fixed inset-x-0 bottom-0 z-30 sd-glass grid grid-cols-4 border-t-[0.5px] border-black/12 px-2 lg:hidden"
    >
      {LINKS.map(({ href, label, icon }, i) => {
        const active = i === current;
        return (
          <Link
            key={href}
            href={href}
            onClick={(e) => tapped(e, i)}
            aria-current={active ? "page" : undefined}
            className={`flex flex-col items-center justify-start gap-0.5 pt-1.5 text-tab active:opacity-60 ${active ? "font-semibold text-nav-on" : "text-nav-ink"}`}
          >
            <Icon name={icon} size={iconSize} />
            {t.nav.tabs[label]}
          </Link>
        );
      })}
    </nav>
  );
}

/** The classes of one sidebar row (also used by the Inbox and User Guide rows). */
export function sidebarRowClass(active: boolean): string {
  return `flex h-10 items-center gap-3 rounded-[10px] px-3 text-subhead ${
    active ? "bg-accent-tint font-semibold text-link" : "text-ink hover:bg-fill/60"
  }`;
}

/** Computers: the tab rows in the sidebar. */
export function SidebarNav({ iconSize }: { iconSize: number }) {
  const { current, tapped } = useTabs();
  const t = useT();
  return (
    <nav aria-label={t.nav.mainNav} className="flex flex-col gap-0.5">
      {LINKS.map(({ href, label, icon }, i) => {
        const active = i === current;
        return (
          <Link
            key={href}
            href={href}
            onClick={(e) => tapped(e, i)}
            aria-current={active ? "page" : undefined}
            className={sidebarRowClass(active)}
          >
            <Icon name={icon} size={iconSize} />
            {t.nav.tabs[label]}
          </Link>
        );
      })}
    </nav>
  );
}
