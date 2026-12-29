"use client";
/**
 * Shown on Home and My Devices when this device found a device on my list that none of my devices
 * approved (no valid seal): it was removed, or couldn't be removed yet (Revision 4 step 3). OK hides it.
 */
import { useDeviceKey, type DeviceNotice } from "@/components/devices/device-key";
import { Button } from "@/components/ui/dialog";

function noticeText({ kind, count }: DeviceNotice): string {
  const many = count > 1;
  if (kind === "unknownRemoved") return many ? `${count} unknown devices were found and removed.` : "An unknown device was found and removed.";
  return many
    ? `${count} unknown devices were found on your list but couldn't be removed yet. Studental will try again.`
    : "An unknown device was found on your list but couldn't be removed yet. Studental will try again.";
}

export function UnknownDeviceNote() {
  const { notice, dismissNotice } = useDeviceKey();
  if (!notice) return null;
  return (
    <div role="status" className="flex items-center gap-3 rounded-card bg-surface px-4 py-3 text-subhead text-ink">
      <p className="flex-1">{noticeText(notice)}</p>
      <Button variant="tinted" size="small" onClick={dismissNotice}>OK</Button>
    </div>
  );
}
