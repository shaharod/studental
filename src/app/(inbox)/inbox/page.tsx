import { InboxPage } from "@/components/inbox/inbox-page";
import { requireUser } from "@/server/auth/session";
import { calendarSettings } from "@/server/calendar/settings";
import { getLocale } from "@/lib/i18n/server";

// The Inbox (M2-H): Schedule and Bookings messages, like Gmail. Which view and which open message
// come from the address (?view=…&open=…), read in the browser: an offline copy of this page is saved
// by path only. The messages load in the browser too (with the device copy for offline).
export default async function InboxRoutePage() {
  const user = await requireUser();
  return <InboxPage settings={calendarSettings(await getLocale())} userId={user.id} now={new Date().toISOString()} />;
}
