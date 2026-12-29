"use client";
/**
 * Shown when I tap a time that isn't green (no partner and I are both open then):
 *  - "onlyMe": I'm open, no partner is -> book without a partner, or cancel.
 *  - "noSlot": I'm not open -> add an open slot first (the link opens New Open Slot at that time); OK.
 *    It never says who else is open there (user, 2026-12-14): I book only in my own open slots.
 * No private bookings for now (2026-12-12, user's decision): every booking is in an open slot.
 */
import { Button, Dialog } from "@/components/ui/dialog";

export type NotFreeSituation = "onlyMe" | "noSlot";

export function NotFreeDialog({
  partnerNames,
  situation,
  onBookWithoutPartner,
  onAddSlot,
  onClose,
}: {
  /** "onlyMe": all my partners (none is open then). */
  partnerNames: string[];
  situation: NotFreeSituation;
  onBookWithoutPartner: () => void;
  /** "noSlot": open New Open Slot at the tapped time. */
  onAddSlot: () => void;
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
            <Button variant="filled" onClick={onBookWithoutPartner}>
              {one ? `Book without ${one}` : "Book without a partner"}
            </Button>
            <Button variant="plain" onClick={onClose}>Cancel</Button>
          </div>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title="No Open Slot" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-sm">You have no open slot at this time.</p>
        <p className="text-subhead text-ink-2">
          To book here,{" "}
          <button type="button" onClick={onAddSlot} className="underline underline-offset-2">
            add an open slot first
          </button>
          .
        </p>
        <Button variant="tinted" onClick={onClose}>OK</Button>
      </div>
    </Dialog>
  );
}
