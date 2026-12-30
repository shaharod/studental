"use client";
/** A booking request's status, in the same soft colors in every palette; `word` = any other small grey word. */
import { useT } from "@/lib/i18n/client";
import type { BookingMessageStatus } from "@/lib/inbox/types";

const COLOR: Record<BookingMessageStatus, string> = {
  waiting: "bg-fill text-ink",
  approved: "bg-[color-mix(in_srgb,var(--color-tile-green)_18%,var(--sd-surface))] text-[var(--sd-card-ink)]",
  declined: "bg-danger-tint text-danger",
  expired: "bg-[color-mix(in_srgb,var(--color-tile-orange)_20%,var(--sd-surface))] text-[var(--sd-card-ink)]",
};
const PILL = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-caption font-medium whitespace-nowrap";

export function StatusPill({ status }: { status: BookingMessageStatus }) {
  return <span className={`${PILL} ${COLOR[status]}`}>{useT().notices.bookingStatus[status]}</span>;
}

export function WordPill({ word }: { word: string }) {
  return <span className={`${PILL} bg-fill text-ink`}>{word}</span>;
}
