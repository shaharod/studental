/** "Privacy Policy · Terms": small links under the login and sign-up forms (L3). */
import Link from "next/link";
import { ROUTES } from "@/lib/auth/routes";
import { getT } from "@/lib/i18n/server";

export async function LegalLinks({ className = "" }: { className?: string }) {
  const t = await getT();
  return (
    <p className={`text-center text-footnote text-ink-2 ${className}`}>
      <Link href={ROUTES.privacy} className="inline-block py-1 text-accent">{t.legal.privacy}</Link>
      <span aria-hidden> · </span>
      <Link href={ROUTES.terms} className="inline-block py-1 text-accent">{t.legal.terms}</Link>
    </p>
  );
}
