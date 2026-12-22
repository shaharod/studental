"use client";
/**
 * The Inbox button (M2-H): an inbox icon at the right of the greeting, on every page after login,
 * with a small red circle = the unread messages in the inbox (not archived), Schedule and Bookings
 * together (no circle when there are none; the icon always stays). It is a link to the Inbox page
 * (APP_ROUTES.inbox), which picks its view by itself.
 *
 * The count comes from InboxCountProvider (components/inbox/inbox-count.tsx): the layout's
 * inboxCounts(), updated by the Inbox page after every load and change, so it follows at once.
 * Push (N1): OLD notifications open an address with ?inbox=… on any page: "bookings" or "schedule"
 * goes on to that view of the Inbox page, anything else ("1") to the Inbox page as it is (no history
 * entry). The app icon's number follows the red count (while online: an offline copy may be older
 * than what a push set); a push arriving while the app is open refreshes the count.
 */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { useInboxCounts } from "@/components/inbox/inbox-count";
import { PatientsWaitingReporter } from "@/components/patients/patients-waiting";
import { useConnection } from "@/components/offline/connection";
import { InboxIcon } from "@/components/ui/icons";
import { INBOX_PARAM, inboxRoute } from "@/lib/app-routes";
import type { CalendarSettings } from "@/lib/calendar/types";
import { setAppBadgeCount } from "@/lib/push/badge";
import { PUSH_SW_MESSAGES } from "@/lib/push/types";

export function RequestsInbox({
  settings,
  userId,
  badgeMax,
  iconSize,
}: {
  /** Icon size (px), the same as the book icon next to it (config nav.headerIconSize). */
  iconSize: number;
  /** Above this many the circle says "<badgeMax>+" (config nav.requestBadgeMax), so it stays small. */
  badgeMax: number;
  settings: CalendarSettings;
  userId: string;
}) {
  const router = useRouter();
  const here = usePathname(); // the Inbox's "‹ Back" comes back here
  const { online } = useConnection();
  const counts = useInboxCounts();
  const count = counts.schedule + counts.bookings;

  // N1: an old notification address (?inbox=…): on to the Inbox page, replacing this address, so
  // Back doesn't come here again.
  const fromNotification = useSearchParams().get(INBOX_PARAM);
  useEffect(() => {
    if (fromNotification === null) return;
    const box = fromNotification === "schedule" || fromNotification === "bookings" ? fromNotification : undefined;
    router.replace(inboxRoute(box));
  }, [fromNotification, router]);

  // N1: the app icon shows the same number as the red circle (only while online, see above).
  useEffect(() => {
    if (online) void setAppBadgeCount(count);
  }, [count, online]);

  // N1: a push arrived while the app is open: get the fresh count. One refresh at a time; pushes
  // during one ask for exactly one more after it. Not while offline (a failing refresh reloads the page).
  const [refreshing, startRefresh] = useTransition();
  const refreshingRef = useRef(false);
  const refreshAgain = useRef(false);
  const onlineRef = useRef(online);
  useEffect(() => {
    refreshingRef.current = refreshing;
    onlineRef.current = online;
  });
  useEffect(() => {
    if (refreshing || !refreshAgain.current) return;
    refreshAgain.current = false;
    if (online) startRefresh(() => router.refresh());
  }, [refreshing, online, router]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== PUSH_SW_MESSAGES.arrived || !onlineRef.current) return;
      if (refreshingRef.current) refreshAgain.current = true;
      else startRefresh(() => router.refresh());
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return (
    <>
      {/* O2: patient changes waiting to be sent, counted in the sign. */}
      <PatientsWaitingReporter dbName={settings.localDbName} userId={userId} />
      <Link
        href={inboxRoute(undefined, undefined, here)}
        aria-label={count === 0 ? "Inbox" : `Inbox: ${count}`}
        title="Inbox"
        className="relative block rounded-full"
        style={{ color: "var(--foreground)", padding: 4, margin: -4 }}
      >
        <InboxIcon size={iconSize} />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute flex items-center justify-center rounded-full font-semibold text-white"
            // Set here, not with style classes, so a phone with an old cached stylesheet still shows it.
            style={{
              top: -2,
              right: -4,
              minWidth: 18,
              height: 18,
              padding: "0 5px",
              fontSize: 11,
              lineHeight: "18px",
              background: "#dc2626",
              boxShadow: "0 0 0 2px var(--background)",
            }}
          >
            {count > badgeMax ? `${badgeMax}+` : count}
          </span>
        )}
      </Link>
    </>
  );
}
