"use client";
/**
 * Shown when I tap a time that isn't green (we aren't both free then):
 *  - "onlyMe":      I'm free, my partner isn't -> book without them, or cancel.
 *  - "onlyPartner": my partner is free, I'm not -> book privately, or book with them
 *                   (that time is marked free for me first).
 *  - "neither":     book privately, or cancel.
 * A private booking is only me; my partner never sees it, and my free time isn't changed.
 */
import { Button, Dialog } from "@/components/ui/dialog";

export type NotFreeSituation = "onlyMe" | "onlyPartner" | "neither";

export function NotFreeDialog({
  partnerName,
  situation,
  busy,
  onBookPrivate,
  onBookWithPartner,
  onBookWithoutPartner,
  onClose,
}: {
  partnerName: string | null;
  situation: NotFreeSituation;
  busy: boolean;
  onBookPrivate: () => void;
  onBookWithPartner: () => void;
  onBookWithoutPartner: () => void;
  onClose: () => void;
}) {
  if (situation === "onlyMe" && partnerName) {
    return (
      <Dialog title={`${partnerName} isn't free`} onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p role="alert" className="text-sm">{partnerName} isn&apos;t free at this time.</p>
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
    ? `You're not free at this time. ${partnerName} is.`
    : partnerName
      ? "Neither of you is free at this time."
      : "You're not free at this time.";
  return (
    <Dialog title="Not marked as free" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-sm">{message}</p>
        <div className="flex flex-col gap-2">
          <Button variant="primary" disabled={busy} onClick={onBookPrivate}>Book as private</Button>
          {canJoin && (
            <Button disabled={busy} onClick={onBookWithPartner}>Book with {partnerName}</Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Dialog>
  );
}
