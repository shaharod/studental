"use client";
// Shown if the booking page fails to load (e.g. the database can't be reached).
export default function PublicBookingError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Your Appointment</h1>
      <p className="text-zinc-700 dark:text-zinc-300">Something went wrong. Please try again in a moment.</p>
      <button type="button" onClick={retry} className="self-start rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
        Try Again
      </button>
    </div>
  );
}
