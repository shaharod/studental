"use client";
/**
 * The computer's left sidebar (lg and up; design pass, 2026-12-29): the app's name, the tabs, a line,
 * the Inbox (red count) and the User Guide, and at the bottom my name, which opens the account menu.
 * Hidden on smaller screens (they have the bottom tab bar and the top row instead).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountMenu } from "@/components/account-menu";
import { SidebarNav, sidebarRowClass } from "@/components/app-nav";
import { InboxSidebarRow } from "@/components/home/requests-inbox";
import { BookIcon } from "@/components/ui/icons";
import { APP_ROUTES, guideRoute } from "@/lib/app-routes";
import { useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/types";
import { SidebarLanguage } from "@/components/settings/quick-language";

export function AppSidebar({
  appName,
  name,
  initials,
  iconSize,
  badgeMax,
  locales,
}: {
  appName: string;
  name: string;
  initials: string;
  iconSize: number;
  badgeMax: number;
  /** The app's languages (config i18n.locales), for the language row. */
  locales: Locale[];
}) {
  const here = usePathname();
  const t = useT();
  return (
    <aside className="sd-sidebar fixed inset-y-0 start-0 z-30 hidden flex-col gap-5 border-e-[0.5px] border-separator bg-sidebar px-3 pt-6 pb-4 lg:flex">
      <Link href={APP_ROUTES.home} className="px-3 text-section text-ink">
        {appName}
      </Link>
      <SidebarNav iconSize={iconSize} />
      <div className="mx-3 border-t-[0.5px] border-separator" />
      <div className="flex flex-col gap-0.5">
        <InboxSidebarRow badgeMax={badgeMax} iconSize={iconSize} className={sidebarRowClass(here === APP_ROUTES.inbox)} />
        <Link
          href={guideRoute(here)}
          aria-current={here === APP_ROUTES.guide ? "page" : undefined}
          className={sidebarRowClass(here === APP_ROUTES.guide)}
        >
          <BookIcon size={iconSize} />
          {t.nav.userGuide}
        </Link>
      </div>
      <div className="mt-auto flex flex-col gap-1">
        <SidebarLanguage locales={locales} className={sidebarRowClass(false)} />
        <AccountMenu variant="sidebar" name={name} initials={initials} />
      </div>
    </aside>
  );
}
