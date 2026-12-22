/** One legal page (Privacy Policy or Terms): title, date, draft notice, sections. */
import Link from "next/link";
import { DRAFT_NOTICE, type LegalText } from "@/lib/legal/texts";

export function LegalPage({ text, updatedOn, other }: { text: LegalText; updatedOn: string; other: { href: string; label: string } }) {
  return (
    <article className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-zinc-500">Studental</p>
        <h1 className="text-2xl font-semibold">{text.title}</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Last updated {updatedOn}</p>
        <p className="rounded-lg bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-900">{DRAFT_NOTICE}</p>
        <p className="text-zinc-700 dark:text-zinc-300">{text.intro}</p>
      </header>
      {text.sections.map((s) => (
        <section key={s.heading} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{s.heading}</h2>
          {s.paragraphs.map((p) => (
            <p key={p} className="text-zinc-700 dark:text-zinc-300">{p}</p>
          ))}
        </section>
      ))}
      <p className="text-sm">
        <Link href={other.href} className="underline">{other.label}</Link>
      </p>
    </article>
  );
}
