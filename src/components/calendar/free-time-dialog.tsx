"use client";
/**
 * My free time.
 *  - "add":  a new block (from the + button or a tap on an empty time). If I'm already free for
 *            all of it, nothing is sent: a pop-up says so. If it overlaps or touches my free time,
 *            the two are joined ("Free time extended.").
 *  - "edit": a block I tapped. Remove all of it (or change the times first to remove only part),
 *            or change the times and save: the block then covers exactly the new times.
 */
import { useState } from "react";
import { Button, Dialog, TimeFields } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { freeTimeChange, outside, type Span } from "@/lib/calendar/free-time";
import { fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import { addAvailability, removeAvailability } from "@/server/calendar/actions";

export function FreeTimeDialog({
  settings,
  mode,
  start,
  end,
  myFree,
  onAlreadyFree,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  mode: "add" | "edit";
  start: string;
  end: string;
  /** My free-time blocks in the dates loaded (ms). */
  myFree: Span[];
  onAlreadyFree: () => void;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const s = toLocalParts(start, settings.timeZone);
  const [times, setTimes] = useState({ date: s.date, from: s.time, to: toLocalParts(end, settings.timeZone).time });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function run(action: "add" | "remove" | "save") {
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    if (!from || !to) return setError("Please check the date and times.");
    const change = action === "add" ? freeTimeChange(myFree, { start: Date.parse(from), end: Date.parse(to) }) : null;
    if (change === "inside") return onAlreadyFree();
    setBusy(true);
    setError(undefined);
    let result = await (action === "remove" ? removeAvailability : addAvailability)(from, to);
    if (result.ok && action === "save") {
      // The new times are added; now remove the parts of the old block that the new times don't cover.
      for (const part of outside({ start, end }, { start: from, end: to })) {
        result = await removeAvailability(part.start, part.end);
        if (!result.ok) break;
      }
    }
    setBusy(false);
    if (!result.ok) return setError(result.error);
    if (change === "extends") return onDone("Free time extended.");
    onDone({ add: "Free time added.", remove: "Free time removed.", save: "Free time changed." }[action]);
  }

  return (
    <Dialog title={mode === "add" ? "Add free time" : "My free time"} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <TimeFields date={times.date} from={times.from} to={times.to} stepMin={settings.gridMin} onChange={setTimes} />
        {mode === "edit" && (
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Change the times and save, or remove it. To remove only part, change the times first, then remove.
          </p>
        )}
        <FormError message={error} />
        {mode === "add" ? (
          <Button variant="primary" disabled={busy} onClick={() => run("add")}>Add free time</Button>
        ) : (
          <div className="flex flex-col gap-2">
            <Button variant="primary" disabled={busy} onClick={() => run("save")}>Save changes</Button>
            <Button variant="danger" disabled={busy} onClick={() => run("remove")}>Remove free time</Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
