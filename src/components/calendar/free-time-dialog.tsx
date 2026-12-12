"use client";
/**
 * My free time.
 *  - "add":  a new block (from the + button or a tap on an empty time). If I'm already free for
 *            all of it, nothing is sent: a pop-up says so. If it overlaps or touches my free time,
 *            the two are joined ("Open slot extended.").
 *  - "match": my partner's free time I tapped: the same as "add", with their times filled in
 *            (I can shorten them first). After it, we're both free then.
 *  - "edit": a block I tapped. Remove all of it (or change the times first to remove only part),
 *            or change the times and save: the block then covers exactly the new times.
 *            If removing is refused (e.g. a patient appointment is in that time), only an OK button is left:
 *            nothing was changed. Changing the times brings the normal buttons back.
 */
import { useState } from "react";
import { Button, Dialog, TimeFields } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { freeTimeChange, type Span } from "@/lib/calendar/free-time";
import { fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import type { CalendarSettings } from "@/lib/calendar/types";
import { addAvailability, removeAvailability } from "@/server/calendar/actions";
import { changeFreeTime } from "./free-time-change";

export function FreeTimeDialog({
  settings,
  mode,
  partnerName,
  start,
  end,
  myFree,
  onAlreadyFree,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  mode: "add" | "match" | "edit";
  /** For "match": whose free time it is. */
  partnerName?: string;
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
  /** The button being worked on: only that one fades; the others ignore taps meanwhile. */
  const [busy, setBusy] = useState<"add" | "remove" | "save" | null>(null);
  /** Removing was refused: nothing to save or remove now, just OK. */
  const [refused, setRefused] = useState(false);

  async function run(action: "add" | "remove" | "save") {
    if (busy) return;
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    if (!from || !to) return setError("Please check the date and times.");
    const change = action === "add" ? freeTimeChange(myFree, { start: Date.parse(from), end: Date.parse(to) }) : null;
    if (change === "inside") return onAlreadyFree();
    setBusy(action);
    setError(undefined);
    const result =
      action === "save"
        ? await changeFreeTime({ start, end }, { start: from, end: to })
        : await (action === "remove" ? removeAvailability : addAvailability)(from, to);
    setBusy(null);
    if (!result.ok) {
      if (action === "remove") setRefused(true);
      return setError(result.error);
    }
    if (mode === "match") return onDone(`You're both open then now.`);
    if (change === "extends") return onDone("Open slot extended.");
    onDone({ add: "Open slot added.", remove: "Open slot removed.", save: "Open slot changed." }[action]);
  }

  return (
    <Dialog title={{ add: "Add open slot", match: `Match ${partnerName}'s open slot`, edit: "My open slot" }[mode]} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {mode === "match" && (
          <p className="text-sm">
            {partnerName} has an open slot then. Open it for you too? You can shorten the times first.
          </p>
        )}
        <TimeFields date={times.date} from={times.from} to={times.to} stepMin={settings.gridMin} onChange={(t) => {
            setTimes(t);
            setRefused(false);
            setError(undefined);
          }}
        />
        {mode === "edit" && !refused && (
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Change the times and save, or remove it. To remove only part, change the times first, then remove.
          </p>
        )}
        <FormError message={error} />
        {refused ? (
          <Button variant="primary" onClick={onClose}>OK</Button>
        ) : mode !== "edit" ? (
          <Button variant="primary" disabled={busy === "add"} onClick={() => run("add")}>
            {mode === "match" ? "I'm open then too" : "Add open slot"}
          </Button>
        ) : (
          <div className="flex flex-col gap-2">
            <Button variant="primary" disabled={busy === "save"} onClick={() => run("save")}>Save changes</Button>
            <Button variant="danger" disabled={busy === "remove"} onClick={() => run("remove")}>Remove open slot</Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
