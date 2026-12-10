"use client";
/** Add or remove my free time for a date and time range. */
import { useState } from "react";
import { Button, Dialog, TimeFields } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import { addAvailability, removeAvailability } from "@/server/calendar/actions";

export function FreeTimeDialog({
  settings,
  start,
  end,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  start: string;
  end: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const s = toLocalParts(start, settings.timeZone);
  const [times, setTimes] = useState({ date: s.date, from: s.time, to: toLocalParts(end, settings.timeZone).time });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function run(action: "add" | "remove") {
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    if (!from || !to) return setError("Please check the date and times.");
    setBusy(true);
    const result = await (action === "add" ? addAvailability : removeAvailability)(from, to);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone(action === "add" ? "Free time added." : "Free time removed.");
  }

  return (
    <Dialog title="My free time" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <TimeFields date={times.date} from={times.from} to={times.to} stepMin={settings.gridMin} onChange={setTimes} />
        <FormError message={error} />
        <div className="flex flex-col gap-2">
          <Button variant="primary" disabled={busy} onClick={() => run("add")}>Add free time</Button>
          <Button variant="danger" disabled={busy} onClick={() => run("remove")}>Remove free time</Button>
        </div>
      </div>
    </Dialog>
  );
}
