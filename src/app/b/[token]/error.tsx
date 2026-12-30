"use client";
import { Button } from "@/components/ui/button";
import { FitLine } from "@/components/ui/fit-line";
import { useT } from "@/lib/i18n/client";

// Shown if the booking page fails to load (e.g. the database can't be reached).
export default function PublicBookingError({ retry }: { error: Error; retry: () => void }) {
  const t = useT();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-8">
      <FitLine className="text-title text-ink">{t.bookingPublic.titleNoName}</FitLine>
      <p className="text-body text-ink-2">{t.bookingPublic.loadFailed}</p>
      <Button variant="filled" onClick={retry} className="self-start">{t.common.retry}</Button>
    </main>
  );
}
