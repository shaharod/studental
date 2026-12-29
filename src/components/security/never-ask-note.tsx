/** The "Studental will never ask for your password" line (small, grey). */
import { NEVER_ASK } from "@/lib/security/never-ask";

export function NeverAskNote({ className = "" }: { className?: string }) {
  return <p className={`text-footnote text-ink-2 ${className}`}>{NEVER_ASK}</p>;
}
