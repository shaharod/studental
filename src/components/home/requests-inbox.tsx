"use client";
/**
 * The Inbox (M2-H), in two parts since the design pass (2026-12-29):
 * - InboxWatcher: the work behind it, mounted ONCE in the app frame (it draws nothing).
 * - InboxButton (phone: the round button in the header) and InboxSidebarRow
 *   (computer: a row in the sidebar): links to the Inbox page with a red count = the unread messages
 *   (not archived), General and Bookings together (no count when there are none). Both may be in the
 *   page at once (one of them hidden by width), so neither does any work of its own.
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
import { Badge } from "@/components/ui/badge";
import { iconButtonClass } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { APP_ROUTES, INBOX_PARAM, inboxRoute } from "@/lib/app-routes";
import type { CalendarSettings } from "@/lib/calendar/types";
import { setAppBadgeCount } from "@/lib/push/badge";
import { PUSH_SW_MESSAGES } from "@/lib/push/types";
import { useT } from "@/lib/i18n/client";

export function InboxWatcher({ settings, userId }: { settings: CalendarSettings; userId: string }) {
  const router = useRouter();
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

  // O2: patient changes waiting to be sent, counted in the sign.
  return <PatientsWaitingReporter dbName={settings.localDbName} userId={userId} />;
}

/** The unread count and the Inbox address (with this page as its "back" target). */
function useInboxLink() {
  const here = usePathname(); // the Inbox's back button comes back here
  const counts = useInboxCounts();
  const t = useT();
  const count = counts.schedule + counts.bookings;
  return { count, href: inboxRoute(undefined, undefined, here), label: count === 0 ? t.inbox.title : t.inbox.withCount(count), title: t.inbox.title };
}

/** Phone: the round Inbox button, the red count on its corner. */
export function InboxButton({ badgeMax, iconSize }: { badgeMax: number; iconSize: number }) {
  const { count, href, label, title } = useInboxLink();
  return (
    <Link href={href} aria-label={label} title={title} className={`sd-topbar-btn ${iconButtonClass("neutral", "large")}`}>
      <Icon name="inbox" size={iconSize} />
      <span aria-hidden className="absolute -end-0.5 -top-0.5">
        <Badge count={count} max={badgeMax} />
      </span>
    </Link>
  );
}

/** Computer: the Inbox row in the sidebar, the red count at its end. */
export function InboxSidebarRow({ badgeMax, iconSize, className }: { badgeMax: number; iconSize: number; className: string }) {
  const { count, href, label, title } = useInboxLink();
  const active = usePathname() === APP_ROUTES.inbox;
  return (
    <Link href={href} aria-label={label} aria-current={active ? "page" : undefined} className={className}>
      <Icon name="inbox" size={iconSize} />
      <span className="flex-1">{title}</span>
      <span aria-hidden>
        <Badge count={count} max={badgeMax} />
      </span>
    </Link>
  );
}
