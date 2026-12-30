"use client";
/**
 * The patient's booking page (L3): who runs the page, for whom, and a privacy link.
 * The patient types nothing; only the time they pick is kept.
 */
import Link from "next/link";
import { ROUTES } from "@/lib/auth/routes";
import { useT } from "@/lib/i18n/client";

export function BookingPrivacyLine({ className = "" }: { className?: string }) {
  const T = useT().bookingPublic;
  return (
    <p className={`text-caption text-ink-2 ${className}`}>
      {T.privacy}{" "}
      <Link href={ROUTES.privacy} className="text-link">{T.privacyPolicy}</Link>
    </p>
  );
}
