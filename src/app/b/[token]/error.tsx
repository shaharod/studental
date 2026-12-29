"use client";
import { Button } from "@/components/ui/button";
import { FitLine } from "@/components/ui/fit-line";

// Shown if the booking page fails to load (e.g. the database can't be reached).
export default function PublicBookingError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <FitLine className="text-title text-ink">Your Appointment</FitLine>
      <p className="text-body text-ink-2">Something went wrong. Please try again in a moment.</p>
      <Button variant="filled" onClick={retry} className="self-start">Try Again</Button>
    </div>
  );
}
