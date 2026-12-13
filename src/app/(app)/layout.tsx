import { DateTime } from "luxon";
import { AccountMenu } from "@/components/account-menu";
import { AppNav } from "@/components/app-nav";
import { TabSlide } from "@/components/tab-slide";
import { InstallBanner } from "@/components/pwa/install-banner";
import { appConfig } from "@/config/app.config";
import { greetingFor } from "@/lib/greeting";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

// Frame around every page after login: the Account menu (person icon) and a greeting (by the local hour), and the page links.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser(); // redirects unless logged in
  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("user_id", user.id).single();

  const { timeZone, greetingHours } = appConfig.calendar;
  const greeting = greetingFor(DateTime.now().setZone(timeZone).hour, greetingHours);
  const { tabSlideMs, tabSlidePx } = appConfig.nav;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 pt-4 pb-6 sm:px-6 sm:pt-6">
      {/* Speed and distance of the tab slide, for globals.css. */}
      <style>{`:root{--tab-slide-ms:${tabSlideMs}ms;--tab-slide-px:${tabSlidePx}px}`}</style>
      <header className="flex flex-col gap-4">
        <InstallBanner appName={appConfig.pwa.shortName} snoozeDays={appConfig.pwa.installBannerSnoozeDays} backupFileOn={appConfig.patients.backupFileOn} />
        <div className="flex items-center gap-2">
          <AccountMenu />
          <h1 className="text-lg font-semibold">
            {greeting}, {firstName(profile?.display_name)}!
          </h1>
        </div>
        <AppNav />
      </header>
      <main className="flex flex-1 flex-col">
        <TabSlide>{children}</TabSlide>
      </main>
    </div>
  );
}

/** "Addison Forbes Montgomery" -> "Addison". */
function firstName(name: string | null | undefined): string {
  return name?.trim().split(/\s+/)[0] ?? "";
}
