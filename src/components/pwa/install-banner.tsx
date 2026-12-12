"use client";
/**
 * A small bar at the top of the app on phones, until the app is installed:
 * "Install Studental on this phone". Tapping it opens the install steps.
 * "Not now" hides it for a while.
 */
import { useState, useSyncExternalStore } from "react";
import { Dialog } from "@/components/ui/dialog";
import { bannerSnoozed, isMobile } from "@/lib/pwa/platform";
import { InstallGuide } from "./install-guide";
import { useIsStandalone } from "./install-state";

const SNOOZE_KEY = "sd_install_banner_snoozed_at";

function shouldOffer(snoozeDays: number): boolean {
  if (!isMobile(navigator.userAgent, navigator.maxTouchPoints)) return false;
  const snoozedAt = Number(localStorage.getItem(SNOOZE_KEY) ?? NaN);
  return !bannerSnoozed(Number.isNaN(snoozedAt) ? null : snoozedAt, Date.now(), snoozeDays);
}

const noSubscribe = () => () => {};

/** appName and snoozeDays come from the central config (pwa.shortName, pwa.installBannerSnoozeDays). */
export function InstallBanner({ appName, snoozeDays, backupFileOn }: { appName: string; snoozeDays: number; backupFileOn: boolean }) {
  const standalone = useIsStandalone();
  const offer = useSyncExternalStore(noSubscribe, () => shouldOffer(snoozeDays), () => false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  if (standalone || !offer || hidden) return null;

  function snooze() {
    localStorage.setItem(SNOOZE_KEY, String(Date.now()));
    setHidden(true);
  }

  return (
    <>
      <div className="flex items-center gap-3 rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">
        <button type="button" onClick={() => setOpen(true)} className="flex-1 text-start font-medium">
          Install {appName} on this device ›
        </button>
        <button type="button" onClick={snooze} className="text-zinc-500">Not now</button>
      </div>
      {open && (
        <Dialog title={`Install ${appName}`} onClose={() => setOpen(false)}>
          <InstallGuide appName={appName} backupFileOn={backupFileOn} onInstalled={() => { setOpen(false); setHidden(true); }} />
        </Dialog>
      )}
    </>
  );
}
