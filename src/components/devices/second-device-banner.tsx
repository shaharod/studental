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
import { useT } from "@/lib/i18n/client";

export function SecondDeviceBanner() {
  const { status } = useDeviceKey();
  const { guard } = useNeedsInternet();
  const t = useT();
  const S = t.devices.second;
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
    <div role="note" aria-label={S.label} className="flex flex-col gap-2 sd-banner rounded-card px-4 py-3 text-subhead text-ink">
      <p>
        <strong>{S.reminder}</strong> {S.text}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="tinted" size="small" onClick={() => choose("later")} {...guard(S.later)}>{S.later}</Button>
        <Button variant="plain" size="small" onClick={() => choose("never")} {...guard(S.never)}>{S.never}</Button>
      </div>
      <p className="text-footnote text-ink-2">
        {S.how}
      </p>
    </div>
  );
}
