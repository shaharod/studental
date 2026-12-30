/** "Privacy · Terms": small links at the bottom of the login and sign-up pages (L3). */
import Link from "next/link";
import { ROUTES } from "@/lib/auth/routes";
import { getT } from "@/lib/i18n/server";

export async function LegalLinks({ className = "" }: { className?: string }) {
  const t = await getT();
  return (
    <p className={`text-center text-footnote text-ink-2 ${className}`}>
      <Link href={ROUTES.privacy} className="inline-block py-1 text-ink-2">{t.legal.privacyShort}</Link>
      <span aria-hidden> · </span>
      <Link href={ROUTES.terms} className="inline-block py-1 text-ink-2">{t.legal.terms}</Link>
    </p>
  );
}
