/**
 * The patient's booking page, bottom (L3): who runs the page, for whom, and a privacy link.
 * The patient types nothing; only the time they pick is kept.
 */
import Link from "next/link";

export const BOOKING_PRIVACY_TEXT =
  "Studental runs this page for the dental student who sent you the link, so you can pick a time for your visit. We keep only the time you pick.";

export function BookingPrivacyLine({ privacyHref }: { privacyHref: string }) {
  return (
    <footer className="mt-auto border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
      {BOOKING_PRIVACY_TEXT}{" "}
      <Link href={privacyHref} className="underline" target="_blank">Privacy Policy</Link>
    </footer>
  );
}
