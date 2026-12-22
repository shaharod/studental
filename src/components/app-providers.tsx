import type { ReactNode } from "react";
import { ConnectionProvider } from "@/components/offline/connection";
import { OutboxProvider } from "@/components/offline/outbox";
import { InboxCountProvider } from "@/components/inbox/inbox-count";
import type { InboxCounts } from "@/lib/inbox/types";
import { offlineSettings } from "@/server/offline/settings";

/**
 * What every logged-in app screen needs around it, with or without the page links: the
 * connection (O1: online or not, saved copies), changes waiting on the device (O2) and the Inbox's
 * unread counts (M2-H). Used by the app frame and by the Inbox's own screen.
 */
export function AppProviders({ userId, counts, children }: { userId: string; counts: InboxCounts; children: ReactNode }) {
  const offline = offlineSettings();
  return (
    // eslint-disable-next-line react-hooks/purity -- the time this page was made (a copy shown offline keeps it)
    <ConnectionProvider renderedAt={Date.now()} userId={userId} settings={offline}>
      <OutboxProvider userId={userId} settings={offline}>
        <InboxCountProvider counts={counts}>{children}</InboxCountProvider>
      </OutboxProvider>
    </ConnectionProvider>
  );
}
