"use client";
/**
 * The Inbox button (M2-H): an inbox icon at the right of the greeting, on every page after login,
 * with a small red circle = the unread messages in the inbox (not archived), both tabs together (no
 * circle when there are none; the icon always stays). Tapping it opens the Inbox (InboxPanel,
 * components/inbox/inbox-panel.tsx): two tabs, Schedule | Bookings, Gmail-like read / unread.
 *
 * The count comes with the page (server inboxCounts()) and, while the Inbox is open, from the panel
 * after every load and change (read, unread, archive, delete, answer), so it follows at once. A newer
 * page load wins again (the panel's count is kept only until the page's counts change).
 * Push (N1): the Inbox opens by itself on an address with ?inbox=… (a tapped notification): "bookings"
 * or "schedule" opens that tab, anything else (older notifications: "1") picks as a tap does; the
 * param is then removed. The app icon's number follows the red count (while online: an offline copy
 * may be older than what a push set); a push arriving while the app is open refreshes the count.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { InboxPanel } from "@/components/inbox/inbox-panel";
import { PatientsWaitingReporter } from "@/components/patients/patients-waiting";
import { useConnection } from "@/components/offline/connection";
import { InboxIcon } from "@/components/ui/icons";
import { INBOX_PARAM } from "@/lib/app-routes";
import type { CalendarSettings } from "@/lib/calendar/types";
import type { InboxBox, InboxCounts } from "@/lib/inbox/types";
import { setAppBadgeCount } from "@/lib/push/badge";
import { PUSH_SW_MESSAGES } from "@/lib/push/types";

/** The tab a tap opens: Bookings only when nothing in Schedule is unread but something in Bookings is. */
function tabFor(c: InboxCounts): InboxBox {
  return c.schedule === 0 && c.bookings > 0 ? "bookings" : "schedule";
}

/** The tab an address's ?inbox= value asks for, or null (then picked as a tap does). */
function tabFromParam(value: string | null): InboxBox | null {
  return value === "schedule" || value === "bookings" ? value : null;
}

export function RequestsInbox({
  counts: fromServer,
  now,
  settings,
  userId,
  badgeMax,
  iconSize,
}: {
  /** Icon size (px), the same as the book icon next to it (config nav.headerIconSize). */
  iconSize: number;
  /** Above this many the circle says "<badgeMax>+" (config nav.requestBadgeMax), so it stays small. */
  badgeMax: number;
  /** Unread messages in the inbox per tab (server inboxCounts()). */
  counts: InboxCounts;
  now: string;
  settings: CalendarSettings;
  userId: string;
}) {
  const router = useRouter();
  /** The open Inbox and the tab it opened on; null = closed. */
  const [openTab, setOpenTab] = useState<InboxBox | null>(null);
  const { online } = useConnection();

  // The panel's counts, kept only while the page's counts are the ones they were reported against:
  // a new page load (new numbers from the server) wins again.
  const [fromPanel, setFromPanel] = useState<{ base: InboxCounts; counts: InboxCounts } | null>(null);
  const current =
    fromPanel && fromPanel.base.schedule === fromServer.schedule && fromPanel.base.bookings === fromServer.bookings
      ? fromPanel.counts
      : fromServer;
  const count = current.schedule + current.bookings;
  // The page's counts as of now, for a panel report that comes from an older render's callback.
  const fromServerRef = useRef(fromServer);
  useEffect(() => {
    fromServerRef.current = fromServer;
  });

  const openInbox = (tab?: InboxBox | null) => setOpenTab(tab ?? tabFor(current));

  // N1: opened from a notification (?inbox=…): open the Inbox on its tab, then take the param out of
  // the address (no history entry), so a reload or Back doesn't open it again.
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const fromNotification = searchParams.get(INBOX_PARAM);
  const openInboxRef = useRef(openInbox);
  useEffect(() => {
    openInboxRef.current = openInbox;
  });
  useEffect(() => {
    if (fromNotification === null) return;
    openInboxRef.current(tabFromParam(fromNotification));
    const rest = new URLSearchParams(window.location.search);
    rest.delete(INBOX_PARAM);
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [fromNotification, pathname, router]);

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
      <button
        type="button"
        onClick={() => openInbox()}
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
      </button>
      {/* Mounted only while open: it opens the device's patient store (names), see InboxPanel. */}
      {openTab && (
        <InboxPanel
          settings={settings}
          userId={userId}
          now={now}
          initialTab={openTab}
          onCounts={(c) => setFromPanel({ base: fromServerRef.current, counts: c })}
          onServerChanged={() => router.refresh()}
          onClose={() => setOpenTab(null)}
        />
      )}
    </>
  );
}
