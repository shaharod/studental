/**
 * The frame around every logged-in screen (design pass, 2026-12-29).
 * - Computers (lg and up): the sidebar at the left, the page next to it.
 * - Phones: the page, and with `tabs` the header (title | Inbox, initials) above it and the tab bar at the bottom.
 * `tabs`: the four tab pages and the pages under them. Without it (Account Settings, the Inbox, the
 * guide) the page has its own round back button and there is no top row or tab bar on the phone.
 * `top`: things above the page (banners, the offline bar), under the top row.
 */
import type { ReactNode } from "react";
import { Suspense } from "react";
import { TabBar } from "@/components/app-nav";
import { AppSidebar } from "@/components/nav/app-sidebar";
import { HeaderTitleProvider } from "@/components/nav/header-title";
import { TopRow } from "@/components/nav/top-row";
import { appConfig } from "@/config/app.config";
import { initials as initialsOf } from "@/lib/greeting";

export function AppFrame({
  name,
  email,
  tabs,
  top,
  children,
}: {
  name: string;
  /** My email, in the sidebar's account menu. */
  email: string;
  tabs: boolean;
  top?: ReactNode;
  children: ReactNode;
}) {
  const { nav, pwa, home, calendar, i18n } = appConfig;
  const initials = initialsOf(name);
  return (
    <HeaderTitleProvider>
    <div className="sd-with-sidebar flex w-full flex-1 flex-col">
      <AppSidebar appName={pwa.shortName} name={name} email={email} initials={initials} iconSize={nav.sidebarIconSize} badgeMax={nav.requestBadgeMax} locales={i18n.locales} />
      <div className={`${tabs ? "sd-frame" : "sd-frame-plain"} flex w-full flex-1 flex-col gap-4 px-page pt-3 lg:pt-8`}>
        {tabs && (
          <Suspense>
            <TopRow
              name={name}
              initials={initials}
              iconSize={nav.headerIconSize}
              badgeMax={nav.requestBadgeMax}
              locales={i18n.locales}
              clock={{ now: new Date().toISOString(), timeZone: calendar.timeZone, greetingHours: calendar.greetingHours, tickSec: home.clockTickSec }}
            />
          </Suspense>
        )}
        {top}
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
      {tabs && <TabBar iconSize={nav.tabIconSize} />}
    </div>
    </HeaderTitleProvider>
  );
}
