"use client";
/**
 * Shown on Home and My Patients while this device isn't added yet (Revision 4): names show as codes here
 * until a device I already use approves this one.
 */
import Link from "next/link";
import { useDeviceKey } from "@/components/devices/device-key";

export function NeedsApprovalBanner({ addHref }: { addHref: string }) {
  const { status } = useDeviceKey();
  if (status.kind !== "needsApproval") return null;
  return (
    <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900">
      <p className="flex-1">Patient names are locked on this device. Add this device to see them.</p>
      <Link href={addHref} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
        Add This Device
      </Link>
    </div>
  );
}
