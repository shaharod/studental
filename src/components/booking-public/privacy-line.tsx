/**
 * The patient's booking page, bottom (L3): who runs the page, for whom, and a privacy link.
 * The patient types nothing; only the time they pick is kept.
 */
import Link from "next/link";
import { getT } from "@/lib/i18n/server";

export async function BookingPrivacyLine({ privacyHref }: { privacyHref: string }) {
  const T = (await getT()).bookingPublic;
  return (
    <footer className="mt-auto px-4 pt-4 text-footnote text-ink-2">
      {T.privacy}{" "}
      <Link href={privacyHref} className="text-accent">{T.privacyPolicy}</Link>
    </footer>
  );
}
