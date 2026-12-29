/** The "Studental will never ask for your password" line (small, grey), in the user's language. */
import { getT } from "@/lib/i18n/server";

export async function NeverAskNote({ className = "" }: { className?: string }) {
  const t = await getT();
  return <p className={`text-footnote text-ink-2 ${className}`}>{t.email.neverAsk}</p>;
}
