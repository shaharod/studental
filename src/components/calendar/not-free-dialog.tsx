"use client";
/**
 * Shown when I tap a time that isn't green (no partner and I are both open then):
 *  - "onlyMe":      I'm open, no partner is -> book without a partner, or cancel.
 *  - "onlyPartner": a partner is open, I'm not -> book with them (that time is marked open for me first), or cancel.
 *  - "neither":     add an open slot first; only OK.
 * No private bookings for now (2026-12-12, user's decision): every booking is in an open slot.
 */
import { Button, Dialog } from "@/components/ui/dialog";
import { joinNames } from "@/lib/calendar/events";

export type NotFreeSituation = "onlyMe" | "onlyPartner" | "neither";

export function NotFreeDialog({
  partnerNames,
  situation,
  busy,
  onBookWithPartner,
  onBookWithoutPartner,
  onClose,
}: {
  /** "onlyPartner": the partners open then (the first is booked). Otherwise: all my partners. */
  partnerNames: string[];
  situation: NotFreeSituation;
  busy: boolean;
  onBookWithPartner: () => void;
  onBookWithoutPartner: () => void;
  onClose: () => void;
}) {
  const one = partnerNames.length === 1 ? partnerNames[0] : null;
  if (situation === "onlyMe" && partnerNames.length > 0) {
    return (
      <Dialog title={one ? `${one} Has No Open Slot` : "No Partner Is Open"} onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p role="alert" className="text-sm">
            {one ? `${one} has no open slot at this time.` : "None of your partners has an open slot at this time."}
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="primary" disabled={busy} onClick={onBookWithoutPartner}>
              {one ? `Book without ${one}` : "Book without a partner"}
            </Button>
            <Button onClick={onClose}>Cancel</Button>
          </div>
        </div>
      </Dialog>
    );
  }
  const canJoin = partnerNames.length > 0 && situation === "onlyPartner";
  const message = canJoin
    ? `You have no open slot at this time. ${joinNames(partnerNames)} ${partnerNames.length > 1 ? "do" : "does"}.`
    : one
      ? "Neither of you has an open slot at this time."
      : partnerNames.length > 1
        ? "You and your partners have no open slot at this time."
        : "You have no open slot at this time.";
  return (
    <Dialog title="No Open Slot" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-sm">{message}</p>
        {!canJoin && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">To book here, add an open slot first (the Open slots button).</p>
        )}
        <div className="flex flex-col gap-2">
          {canJoin && (
            <Button variant="primary" disabled={busy} onClick={onBookWithPartner}>Book with {partnerNames[0]}</Button>
          )}
          <Button onClick={onClose}>{canJoin ? "Cancel" : "OK"}</Button>
        </div>
      </div>
    </Dialog>
  );
}
