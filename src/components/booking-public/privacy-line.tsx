/**
 * The patient's booking page, bottom (L3): who runs the page, for whom, and a privacy link.
 * The patient types nothing; only the time they pick is kept.
 */
import Link from "next/link";

export const BOOKING_PRIVACY_TEXT =
  "Studental runs this page for the dental student who sent you the link, so you can pick a time for your visit. We keep only the time you pick.";

export function BookingPrivacyLine({ privacyHref }: { privacyHref: string }) {
  return (
    <footer className="mt-auto px-4 pt-4 text-footnote text-ink-2">
      {BOOKING_PRIVACY_TEXT}{" "}
      <Link href={privacyHref} className="text-accent">Privacy Policy</Link>
    </footer>
  );
}
