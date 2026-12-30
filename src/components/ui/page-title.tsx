/**
 * A page's large title (design pass, 2026-12-29), with an optional round ‹ back button before it
 * and buttons at the end. `kicker`: a small grey capital line above (Home: the date).
 */
import type { ReactNode } from "react";
import { BackButton } from "./button";
import { FitLine } from "./fit-line";

export function PageTitle({
  title,
  kicker,
  back,
  actions,
  titleInHeader = false,
}: {
  title: ReactNode;
  kicker?: ReactNode;
  /** Where the ‹ goes, and its name for screen readers ("My Patients"). */
  back?: { href: string; label: string };
  actions?: ReactNode;
  /** The four tab pages: on phones the header above already says the title (nav/top-row.tsx). */
  titleInHeader?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 pt-2 pb-4">
      {back && <BackButton href={back.href} label={back.label} />}
      <div className="flex items-end justify-between gap-3">
        <div className={`min-w-0 ${titleInHeader ? "hidden lg:block" : ""}`}>
          {kicker && <p className="text-footnote font-semibold tracking-wide text-ink-2 uppercase">{kicker}</p>}
          <FitLine className="text-large-title text-ink">{title}</FitLine>
        </div>
        {actions && <div className="ms-auto flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
