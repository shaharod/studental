"use client";
/**
 * Shown when I tap a time that isn't green (we aren't both free then):
 *  - "onlyMe":      I'm free, my partner isn't -> book without them, or cancel.
 *  - "onlyPartner": my partner is free, I'm not -> book with them (that time is marked free for me first), or cancel.
 *  - "neither":     add an open slot first; only OK.
 * No private bookings for now (2026-12-12, user's decision): every booking is in an open slot.
 */
import { Button, Dialog } from "@/components/ui/dialog";

export type NotFreeSituation = "onlyMe" | "onlyPartner" | "neither";

export function NotFreeDialog({
  partnerName,
  situation,
  busy,
  onBookWithPartner,
  onBookWithoutPartner,
  onClose,
}: {
  partnerName: string | null;
  situation: NotFreeSituation;
  busy: boolean;
  onBookWithPartner: () => void;
  onBookWithoutPartner: () => void;
  onClose: () => void;
}) {
  if (situation === "onlyMe" && partnerName) {
    return (
      <Dialog title={`${partnerName} has no open slot`} onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p role="alert" className="text-sm">{partnerName} has no open slot at this time.</p>
          <div className="flex flex-col gap-2">
            <Button variant="primary" disabled={busy} onClick={onBookWithoutPartner}>Book without {partnerName}</Button>
            <Button onClick={onClose}>Cancel</Button>
          </div>
        </div>
      </Dialog>
    );
  }
  const canJoin = partnerName !== null && situation === "onlyPartner";
  const message = canJoin
    ? `You have no open slot at this time. ${partnerName} does.`
    : partnerName
      ? "Neither of you has an open slot at this time."
      : "You have no open slot at this time.";
  return (
    <Dialog title="No open slot" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-sm">{message}</p>
        {!canJoin && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">To book here, add an open slot first (the Open slots button).</p>
        )}
        <div className="flex flex-col gap-2">
          {canJoin && (
            <Button variant="primary" disabled={busy} onClick={onBookWithPartner}>Book with {partnerName}</Button>
          )}
          <Button onClick={onClose}>{canJoin ? "Cancel" : "OK"}</Button>
        </div>
      </div>
    </Dialog>
  );
}
