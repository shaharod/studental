import { AppProviders } from "@/components/app-providers";
import { OfflineBar } from "@/components/offline/offline-bar";
import { sendPushSoon } from "@/server/admin/push-send";
import { requireUser } from "@/server/auth/session";
import { inboxCounts } from "@/server/inbox/actions";
import { offlineSettings } from "@/server/offline/settings";

// The Inbox's own screen (user 2026-12-22): like Account Settings, no greeting and no page links;
// the page has its own "‹ Back". It keeps what the app frame gives every screen (online or not,
// changes waiting on the device, the unread counts) and the offline bar.
export default async function InboxLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser(); // redirects unless logged in
  sendPushSoon(); // anything still waiting to be sent, as in the app frame
  const counts = await inboxCounts();
  return (
    <AppProviders userId={user.id} counts={counts.ok ? counts.data : { schedule: 0, bookings: 0 }}>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 pt-4 pb-6 sm:px-6 sm:pt-6">
        <OfflineBar timeZone={offlineSettings().timeZone} />
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
    </AppProviders>
  );
}
