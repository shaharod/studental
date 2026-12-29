"use client";
/**
 * My free time.
 *  - "add":  a new block (from the + button or a tap on an empty time). If I'm already free for
 *            all of it, with the same "Visible to", nothing is sent: a pop-up says so. If it overlaps or touches my free time,
 *            the two are joined ("Open slot extended.").
 *  - "match": my partner's free time I tapped: the same as "add", with their times filled in
 *            (I can shorten them first). After it, we're both free then.
 *  - "edit": a block I tapped. Remove all of it (or change the times first to remove only part),
 *            or change the times and save: the block then covers exactly the new times.
 *            If removing is refused (e.g. a patient appointment is in that time), only an OK button is left:
 *            nothing was changed. Changing the times brings the normal buttons back.
 * Each has "Visible to" (M2-B2): All Partners (default) or only some, when I have partners.
 */
import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { Button, Dialog, TimeFields } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { freeTimeChange, type Span } from "@/lib/calendar/free-time";
import { fromLocalParts, toLocalParts } from "@/lib/calendar/time";
import type { AvailabilityBlock, CalendarSettings, Person } from "@/lib/calendar/types";
import { sameVisibility, type VisibleTo } from "@/lib/calendar/visibility";
import { addAvailability, removeAvailability } from "@/server/calendar/actions";
import { changeFreeTime } from "./free-time-change";
import { VisibleToField } from "./visible-to-field";
import { NeedsInternetNote, useNeedsInternet } from "@/components/offline/needs-internet";

export function FreeTimeDialog({
  settings,
  mode,
  partnerName,
  start,
  end,
  myFree,
  myBlocks,
  partners,
  visibleTo: initialVisibleTo = null,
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
  /** The same blocks with who sees each (to tell "already open" from "changing who sees it"). */
  myBlocks: AvailabilityBlock[];
  /** My partners (for "Visible to"). */
  partners: Person[];
  /** "edit": who sees the block now. */
  visibleTo?: VisibleTo;
  onAlreadyFree: () => void;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { guard } = useNeedsInternet();
  const s = toLocalParts(start, settings.timeZone);
  const [times, setTimes] = useState({ date: s.date, from: s.time, to: toLocalParts(end, settings.timeZone).time });
  const [visibleTo, setVisibleTo] = useState<VisibleTo>(initialVisibleTo);
  const t = useT();
  const T = t.calendar;
  const [error, setError] = useState<string>();
  /** The button being worked on: only that one fades; the others ignore taps meanwhile. */
  const [busy, setBusy] = useState<"add" | "remove" | "save" | null>(null);
  /** Removing was refused: nothing to save or remove now, just OK. */
  const [refused, setRefused] = useState(false);

  async function run(action: "add" | "remove" | "save") {
    if (busy) return;
    const from = fromLocalParts(times.date, times.from, settings.timeZone);
    const to = fromLocalParts(times.date, times.to, settings.timeZone);
    if (!from || !to) return setError(T.checkDateTimes);
    const change = action === "add" ? freeTimeChange(myFree, { start: Date.parse(from), end: Date.parse(to) }) : null;
    // Already open then: nothing to do, unless who sees it changes.
    const overlapping = myBlocks.filter((b) => Date.parse(b.start) < Date.parse(to) && Date.parse(from) < Date.parse(b.end));
    const seenChanges = overlapping.some((b) => !sameVisibility(b.visibleTo, visibleTo));
    if (change === "inside" && !seenChanges) return onAlreadyFree();
    setBusy(action);
    setError(undefined);
    const result =
      action === "save"
        ? await changeFreeTime({ start, end }, { start: from, end: to }, visibleTo)
        : action === "remove"
          ? await removeAvailability(from, to)
          : await addAvailability(from, to, visibleTo);
    setBusy(null);
    if (!result.ok) {
      if (action === "remove") setRefused(true);
      return setError(result.error);
    }
    if (mode === "match") return onDone(T.bothOpenNow);
    if (change === "inside") return onDone(T.slotChanged);
    if (change === "extends") return onDone(T.slotExtended);
    onDone({ add: T.slotAdded, remove: T.slotRemoved, save: T.slotChanged }[action]);
  }

  return (
    <Dialog title={{ add: T.addSlot, match: T.matchTitle(partnerName ?? ""), edit: T.mySlot }[mode]} onClose={onClose}>
      {/* Sections: times, Visible To, buttons, with more room between them than inside them. */}
      <div className="flex flex-col gap-7">
        {mode === "match" && (
          <p className="text-sm">
            {T.matchText(partnerName ?? "")}
          </p>
        )}
        <TimeFields icons date={times.date} from={times.from} to={times.to} onChange={(t) => {
            setTimes(t);
            setRefused(false);
            setError(undefined);
          }}
        />
        <VisibleToField
          partners={partners}
          value={visibleTo}
          onChange={(v) => {
            setVisibleTo(v);
            setRefused(false);
            setError(undefined);
          }}
        />
        <div className="flex flex-col gap-2">
          <FormError message={error} />
          {refused ? (
            <Button variant="filled" onClick={onClose}>{t.common.ok}</Button>
          ) : mode !== "edit" ? (
            <Button variant="filled" onClick={() => run("add")} {...guard(mode === "match" ? T.openToo : T.addSlot, busy === "add")}>
              {mode === "match" ? T.openToo : T.addSlot}
            </Button>
          ) : (
            <div className="flex flex-col gap-2">
              <Button variant="filled" onClick={() => run("save")} {...guard(T.saveChanges, busy === "save")}>{T.saveChanges}</Button>
              <Button variant="destructive" onClick={() => run("remove")} {...guard(T.remove, busy === "remove")}>{T.remove}</Button>
            </div>
          )}
          <NeedsInternetNote />
        </div>
      </div>
    </Dialog>
  );
}
