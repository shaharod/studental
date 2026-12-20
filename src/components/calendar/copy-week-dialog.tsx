"use client";
/**
 * "Copy last week" (free-time screen): asks before copying my free time from the week before
 * into the week shown, each seen by the same partners. Nothing is removed; copied blocks join
 * any free time already there.
 */
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import type { IsoRange } from "@/lib/calendar/free-time";
import type { VisibleTo } from "@/lib/calendar/visibility";
import { addAvailability } from "@/server/calendar/actions";
import { newActionId } from "@/lib/schedule/action-id";
import { useNeedsInternet } from "@/components/offline/needs-internet";

export function CopyWeekDialog({
  plan,
  hadAny,
  onClose,
  onDone,
}: {
  /** What will be added (already moved one week ahead), each with who sees it. */
  plan: (IsoRange & { visibleTo?: VisibleTo })[];
  /** Did I have any free time last week at all? (Only changes the message when there's nothing to copy.) */
  hadAny: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { guard } = useNeedsInternet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function copy() {
    setBusy(true);
    setError(undefined);
    // One action id for the whole copy: partners get one notice, not one per slot (M2-D).
    const actionId = newActionId();
    for (const b of plan) {
      const r = await addAvailability(b.start, b.end, b.visibleTo ?? null, actionId);
      if (!r.ok) {
        setBusy(false);
        return setError(r.error);
      }
    }
    setBusy(false);
    onDone(plan.length === 1 ? "Copied 1 open slot from last week." : `Copied ${plan.length} open slots from last week.`);
  }

  if (plan.length === 0) {
    return (
      <Dialog title="Nothing to Copy" onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p className="text-sm">
            {hadAny
              ? "Last week's open slots are already here (or their days are over)."
              : "You had no open slots last week."}
          </p>
          <Button variant="primary" onClick={onClose}>OK</Button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title="Copy Last Week" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          Copy your open slots from last week into this week ({plan.length === 1 ? "1 slot" : `${plan.length} slots`})?
          Nothing you already have is removed.
        </p>
        <FormError message={error} />
        <div className="flex flex-col gap-2">
          <Button variant="primary" onClick={copy} {...guard("Copy", busy)}>Copy</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Dialog>
  );
}
