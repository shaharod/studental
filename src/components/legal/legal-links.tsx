/** "Privacy Policy · Terms": small links under the login and sign-up forms (L3). */
import Link from "next/link";
import { ROUTES } from "@/lib/auth/routes";

export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <p className={`text-center text-xs text-zinc-500 dark:text-zinc-400 ${className}`}>
      <Link href={ROUTES.privacy} className="underline">Privacy Policy</Link>
      <span aria-hidden> · </span>
      <Link href={ROUTES.terms} className="underline">Terms</Link>
    </p>
  );
}
