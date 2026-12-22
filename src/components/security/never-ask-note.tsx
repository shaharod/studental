/** The "Studental will never ask for your password or recovery key" line (small, grey). */
import { NEVER_ASK } from "@/lib/security/never-ask";

export function NeverAskNote({ className = "" }: { className?: string }) {
  return <p className={`text-xs text-zinc-600 dark:text-zinc-400 ${className}`}>{NEVER_ASK}</p>;
}
