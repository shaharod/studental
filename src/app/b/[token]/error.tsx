"use client";
import { Button } from "@/components/ui/button";
import { FitLine } from "@/components/ui/fit-line";
import { useT } from "@/lib/i18n/client";

// Shown if the booking page fails to load (e.g. the database can't be reached).
export default function PublicBookingError({ retry }: { error: Error; retry: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <FitLine className="text-title text-ink">{t.bookingPublic.titleNoName}</FitLine>
      <p className="text-body text-ink-2">{t.bookingPublic.loadFailed}</p>
      <Button variant="filled" onClick={retry} className="self-start">{t.common.retry}</Button>
    </div>
  );
}
