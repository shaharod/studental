"use client";
/**
 * A phone browser shows patient codes only (user, 2026-12-31): names and phones live in the installed app.
 *  - NamesInApp: the line that says so, with a link to the install steps. Draws nothing on computers and in the
 *    installed app, so screens can put it wherever a name or phone would show or be typed.
 *    While names are off for everyone (config patients.namesOn) it draws nothing either, except on the device
 *    screens (`devices`), where it says that devices are added from the app or a computer.
 *  - NamesInAppDialog: the same as a window, for things that can't be done without names (Add Patient, Find Duplicates).
 */
import { useState } from "react";
import { createPortal } from "react-dom";
import { useDeviceKey } from "@/components/devices/device-key";
import { InstallGuide } from "@/components/pwa/install-guide";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useEscapeToClose } from "@/components/ui/open-list";
import { Window } from "@/components/ui/window";
import { useT } from "@/lib/i18n/client";

const LOOK = {
  /** Small text under a group or in a window. */
  line: "text-footnote text-ink-2",
  /** A box of its own at the top of a page. */
  banner: "flex flex-wrap items-center gap-x-3 gap-y-2 sd-banner rounded-card px-4 py-3 text-subhead text-ink",
};

export function NamesInApp({ look = "line", className = "", devices = false }: { look?: keyof typeof LOOK; className?: string; devices?: boolean }) {
  const { phoneBrowser, namesOn, app } = useDeviceKey();
  const t = useT();
  const [open, setOpen] = useState(false);
  useEscapeToClose(open, () => setOpen(false)); // only this window, not the one it was opened from
  if (!phoneBrowser || (!namesOn && !devices)) return null;
  const install = t.home.tips.install.title;
  return (
    <div role="note" className={`${LOOK[look]} ${className}`}>
      <span className={look === "banner" ? "min-w-48 flex-1" : ""}>{t.devices.phoneBrowser.namesInApp}</span>{" "}
      <button type="button" onClick={() => setOpen(true)} className={look === "banner" ? buttonClass("filled", "small") : "text-link"}>
        {install}
      </button>
      {open &&
        createPortal(
          <Window title={t.pwa.installTitle(app.name)} onClose={() => setOpen(false)}>
            <InstallGuide appName={app.name} backupFileOn={app.backupFileOn} onInstalled={() => setOpen(false)} />
          </Window>,
          document.body,
        )}
    </div>
  );
}

/** In place of a whole settings screen (Add This Device, Approve a Device, Start Over). */
export function NamesInAppCard() {
  return (
    <Card className="p-4">
      <NamesInApp devices />
    </Card>
  );
}

export function NamesInAppDialog({ title, onClose }: { title: string; onClose: () => void }) {
  const { app } = useDeviceKey();
  const t = useT();
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="flex flex-col gap-4 text-subhead text-ink">
        <p role="note">{t.devices.phoneBrowser.namesInApp}</p>
        <InstallGuide appName={app.name} backupFileOn={app.backupFileOn} onInstalled={onClose} />
      </div>
    </Dialog>
  );
}
