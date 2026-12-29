"use client";
/**
 * The phone's slim top row (design pass, 2026-12-29), above each tab page's title: my initials (the
 * account menu) at the start, the Inbox at the end. On a page under a tab (one patient, one course)
 * the round back button takes the initials' place. In Hebrew the two ends swap by themselves.
 * Computers have both in the sidebar, so there the row shows only a back button, on inner pages.
 *
 * Back target: the tab's own page ("My Patients", "Courses"), or Home when the page was opened from
 * Home (?from=home, BACK_FROM).
 */
import { usePathname, useSearchParams } from "next/navigation";
import { AccountMenu } from "@/components/account-menu";
import { isInnerPage, tabIndex } from "@/components/app-nav";
import { InboxButton } from "@/components/home/requests-inbox";
import { BackButton } from "@/components/ui/button";
import { APP_ROUTES, BACK_FROM } from "@/lib/app-routes";
import { useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/types";

const TAB_PAGES = [
  { href: APP_ROUTES.home, label: "home" },
  { href: APP_ROUTES.calendar, label: "calendar" },
  { href: APP_ROUTES.patients, label: "patients" },
  { href: APP_ROUTES.courses, label: "courses" },
] as const;

export function TopRow({
  name,
  initials,
  iconSize,
  badgeMax,
  locales,
}: {
  name: string;
  initials: string;
  iconSize: number;
  badgeMax: number;
  /** The app's languages (config i18n.locales), for the Account menu's language switch. */
  locales: Locale[];
}) {
  const path = usePathname();
  const t = useT();
  const fromHome = useSearchParams().get(BACK_FROM.param) === BACK_FROM.home;
  const inner = isInnerPage(path);
  const back = fromHome ? TAB_PAGES[0] : TAB_PAGES[tabIndex(path)];
  return (
    // <header>: the page's banner (screen readers and tests find the Inbox button in it).
    <header className={`flex items-center justify-between gap-3 ${inner ? "" : "lg:hidden"}`}>
      {inner && back ? (
        <BackButton href={back.href} label={t.nav.backTo(t.nav.pages[back.label])} />
      ) : (
        <AccountMenu variant="circle" name={name} initials={initials} locales={locales} />
      )}
      <div className="lg:hidden">
        <InboxButton badgeMax={badgeMax} iconSize={iconSize} />
      </div>
    </header>
  );
}
