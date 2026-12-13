"use client";
/**
 * Bottom of Account Settings: "Log out of all devices" (e.g. after losing a phone).
 * Asks once more before it acts.
 */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { signOutEverywhere } from "@/server/auth/actions";

export function LogOutEverywhere() {
  const [asking, setAsking] = useState(false);
  return (
    <section className="flex flex-col gap-3">
      <Button variant="danger" onClick={() => setAsking(true)}>Log out of all devices</Button>
      {asking && (
        <Dialog title="Log out of all devices?" onClose={() => setAsking(false)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              You&apos;ll be logged out on every phone and computer, this one too, and will need to log in again on each.
            </p>
            <div className="flex flex-col gap-2">
              <form action={signOutEverywhere}>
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
