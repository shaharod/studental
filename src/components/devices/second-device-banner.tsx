"use client";
/**
 * Home, for someone with only one device (Revision 4 step 3): add a second one as a backup.
 * The server decides whether to show it, so every device agrees: "Remind Me Next Time" hides it until
 * the next calendar day, "Never Show Again" for good. Either button hides it here at once.
 */
import { useEffect, useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { Button } from "@/components/ui/dialog";
import { getDeviceNudge, setDeviceNudge } from "@/server/devices/actions";

export function SecondDeviceBanner() {
  const { status } = useDeviceKey();
  const { guard } = useNeedsInternet();
  const ready = status.kind === "ready";
  const [show, setShow] = useState(false);

  // Asked only once this device is set up: a first device registers itself after the page has loaded.
  useEffect(() => {
    if (!ready) return;
    let live = true;
    getDeviceNudge().then(
      (r) => live && setShow(r.ok && r.data.show),
      () => {}, // offline: no banner
    );
    return () => {
      live = false;
    };
  }, [ready]);

  function choose(choice: "later" | "never") {
    setShow(false);
    setDeviceNudge(choice).catch(() => {}); // not saved: it simply shows again next time
  }

  if (!ready || !show) return null;
  return (
    <div role="note" aria-label="Add a second device" className="flex flex-col gap-2 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900">
      <p>
        <strong>Reminder:</strong> Add a second device as a backup. If you lose this one, your patient names are lost.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="small" onClick={() => choose("later")} {...guard("Remind Me Next Time")}>Remind Me Next Time</Button>
        <Button size="small" onClick={() => choose("never")} {...guard("Never Show Again")}>Never Show Again</Button>
      </div>
      <p className="text-xs text-zinc-500 italic dark:text-zinc-400">
        Log in on another phone or computer to add it. You can also do this later in Account Settings → My Devices.
      </p>
    </div>
  );
}
