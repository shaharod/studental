"use client";
/**
 * Shown before booking at a time I haven't marked as free.
 *  - My partner is free then: book privately, or book with them (that time is marked free for me first).
 *  - Otherwise: book privately, or cancel.
 * A private booking is only me; my partner never sees it, and my free time isn't changed.
 */
import { Button, Dialog } from "@/components/ui/dialog";

export function NotFreeDialog({
  partnerName,
  partnerFree,
  busy,
  onBookPrivate,
  onBookWithPartner,
  onClose,
}: {
  partnerName: string | null;
  /** My partner has marked this whole time as free (and isn't booked then). */
  partnerFree: boolean;
  busy: boolean;
  onBookPrivate: () => void;
  onBookWithPartner: () => void;
  onClose: () => void;
}) {
  const canJoin = partnerName !== null && partnerFree;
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
