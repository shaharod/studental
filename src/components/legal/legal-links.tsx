/** "Privacy Policy · Terms": small links under the login and sign-up forms (L3). */
import Link from "next/link";
import { ROUTES } from "@/lib/auth/routes";

export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <p className={`text-center text-footnote text-ink-2 ${className}`}>
      <Link href={ROUTES.privacy} className="inline-block py-1 text-accent">Privacy Policy</Link>
      <span aria-hidden> · </span>
      <Link href={ROUTES.terms} className="inline-block py-1 text-accent">Terms</Link>
    </p>
  );
}
