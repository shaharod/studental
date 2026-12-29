/** One legal page (Privacy Policy or Terms): round ‹, title, date, draft notice, the text in a white card. */
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { FitLine } from "@/components/ui/fit-line";
import { Card } from "@/components/ui/card";
import { appConfig } from "@/config/app.config";
import { LegalBackLink } from "./back-link";
import type { LegalText } from "@/lib/legal/texts";
import { getT } from "@/lib/i18n/server";

export async function LegalPage({ text, updatedOn, other }: { text: LegalText; updatedOn: string; other: { href: string; label: string } }) {
  const t = await getT();
  return (
    <article className="flex flex-col gap-5">
      <LegalBackLink />
      <header>
        <p className="text-footnote font-semibold text-ink-2">{appConfig.pwa.shortName}</p>
        <FitLine className="text-large-title text-ink">{text.title}</FitLine>
        <p className="mt-1 text-subhead text-ink-2">{t.legal.lastUpdated(updatedOn)}</p>
      </header>
      <p className="rounded-card bg-surface px-4 py-3 text-subhead text-ink-2">{t.legal.draft}</p>
      <Card className="flex flex-col gap-6 p-5">
        <p className="text-body text-ink">{text.intro}</p>
        {text.sections.map((s) => (
          <section key={s.heading} className="flex flex-col gap-2">
            <FitLine as="h2" className="text-headline text-ink">{s.heading}</FitLine>
            {s.paragraphs.map((p) => (
              <p key={p} className="text-body text-ink">{p}</p>
            ))}
          </section>
        ))}
      </Card>
      {/* replace: Back still goes to the page the first of the two was opened from. */}
      <Link href={other.href} replace className={buttonClass("tinted", "small")}>{other.label}</Link>
    </article>
  );
}
