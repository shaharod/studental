"use client";
/**
 * Bottom of Account Settings: "Log out of all devices" (e.g. after losing a phone).
 * Asks once more before it acts.
 */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { signOutEverywhere } from "@/server/auth/actions";

export function LogOutEverywhere() {
  const [asking, setAsking] = useState(false);
  return (
    <section className="flex flex-col gap-3">
      {/* Plain red text under the list, like the last row of a phone's Settings. */}
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="self-start text-sm font-medium text-red-700 hover:underline dark:text-red-300"
      >
        Log out of all devices
      </button>
      {asking && (
        <Dialog title="Log out of all devices?" onClose={() => setAsking(false)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              You&apos;ll be logged out on every phone and computer, this one too, and will need to log in again on each.
            </p>
            <div className="flex flex-col gap-2">
              {/* This device's saved offline copies go first; other devices drop theirs on their next page load. */}
              <form action={async () => { await wipeOfflineData(); await signOutEverywhere(); }}>
                <Button type="submit" variant="danger" className="w-full">Log out everywhere</Button>
              </form>
              <Button onClick={() => setAsking(false)}>Cancel</Button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  );
}
