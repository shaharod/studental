"use client";
/**
 * Shown on Home and My Devices when this device found a device on my list that none of my devices
 * approved (no valid seal): it was removed, or couldn't be removed yet (Revision 4 step 3). OK hides it.
 */
import { useDeviceKey, type DeviceNotice } from "@/components/devices/device-key";
import { Button } from "@/components/ui/dialog";
import type { Messages } from "@/lib/i18n/messages";
import { useT } from "@/lib/i18n/client";

function noticeText({ kind, count }: DeviceNotice, t: Messages): string {
  return kind === "unknownRemoved" ? t.devices.unknown.removed(count) : t.devices.unknown.notRemoved(count);
}

export function UnknownDeviceNote() {
  const { notice, dismissNotice } = useDeviceKey();
  const t = useT();
  if (!notice) return null;
  return (
    <div role="status" className="flex items-center gap-3 sd-banner rounded-card px-4 py-3 text-subhead text-ink">
      <p className="flex-1">{noticeText(notice, t)}</p>
      <Button variant="tinted" size="small" onClick={dismissNotice}>{t.common.ok}</Button>
    </div>
  );
}
