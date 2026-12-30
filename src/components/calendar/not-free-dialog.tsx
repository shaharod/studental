"use client";
/**
 * Shown when I tap a time that isn't green (no partner and I are both open then):
 *  - "onlyMe": I'm open, no partner is -> book without a partner, or cancel.
 *  - "noSlot": I'm not open -> add an open slot first (the link opens New Open Slot at that time); OK.
 *    It never says who else is open there (user, 2026-12-14): I book only in my own open slots.
 * No private bookings for now (2026-12-12, user's decision): every booking is in an open slot.
 */
import { useT } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { Window } from "@/components/ui/window";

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
  const t = useT();
  const T = t.calendar;
  const one = partnerNames.length === 1 ? partnerNames[0] : null;
  if (situation === "onlyMe" && partnerNames.length > 0) {
    return (
      <Window title={one ? T.noOpenNamedTitle(one) : T.noPartnerOpenTitle} onClose={onClose}>
        <div className="flex flex-col gap-4 pb-1">
          <p role="alert" className="px-1 text-body">
            {one ? T.noOpenNamed(one) : T.noPartnerOpen}
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="filled" onClick={onBookWithoutPartner}>
              {one ? T.bookWithoutNamed(one) : T.bookWithoutPartner}
            </Button>
            <Button variant="plain" onClick={onClose}>{t.common.cancel}</Button>
          </div>
        </div>
      </Window>
    );
  }
  return (
    <Window title={T.noOpenTitle} onClose={onClose}>
      <div className="flex flex-col gap-4 pb-1">
        <p role="alert" className="px-1 text-body">{T.noOpenMine}</p>
        <p className="px-1 text-subhead text-ink-2">
          {T.addSlotFirstBefore}
          <button type="button" onClick={onAddSlot} className="text-link underline underline-offset-2">
            {T.addSlotFirstLink}
          </button>
          {T.addSlotFirstAfter}
        </p>
        <Button variant="tinted" onClick={onClose}>{t.common.ok}</Button>
      </div>
    </Window>
  );
}
