"use client";
/**
 * Home, "Finish Setting Up": the setup steps still to do, each a tip with a × that takes it off Home.
 * "2 of 5 done" opens the full list in Account Settings (closed ones too); "Hide" takes the whole section off
 * Home, on every device, until it is turned on again there. The section also goes when no tip is left.
 * Phone: rows of one card. Computer: a small card each, side by side. The steps: use-setup-steps.tsx.
 */
import Link from "next/link";
import { useState } from "react";
import { buttonClass, ROW_PRESS } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { APP_ROUTES, accountScreenRoute } from "@/lib/app-routes";
import type { ActionResult } from "@/lib/calendar/types";
import { useT } from "@/lib/i18n/client";
import { StepAction, StepBody, useSetupSteps, type SetupProps } from "./use-setup-steps";

export function SetupTips(props: SetupProps) {
  const t = useT();
  const setup = useSetupSteps(props, APP_ROUTES.home);
  const { steps } = setup;
  const [error, setError] = useState<string | null>(null);
  if (steps === null || setup.sectionHidden || steps.onHome.length === 0) return null;

  /** Not saved: what was closed is back, with a line saying why. */
  async function close(change: () => Promise<ActionResult>) {
    setError(null);
    const r = await change();
    if (!r.ok) setError(r.error);
  }

  return (
    <section aria-labelledby="home-setup" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5 ps-1">
        <h2 id="home-setup" className="me-auto pe-2 text-section text-ink">{t.home.finishSetup}</h2>
        <Link href={accountScreenRoute(APP_ROUTES.accountSetup, APP_ROUTES.home)} className={`${buttonClass("tinted", "small")} whitespace-nowrap`}>
          <span className="sd-press-text">{t.home.setupDone(steps.done, steps.total)}</span>
        </Link>
        <button
          type="button"
          title={t.home.hideSetup}
          aria-label={t.home.hideSetup}
          onClick={() => close(() => setup.setSectionHidden(true))}
          className={`${buttonClass("plain", "small")} -me-1 px-2.5!`}
        >
          <span className="sd-press-text">{t.home.hide}</span>
        </button>
      </div>
      {error && <p role="alert" className="ps-1 text-footnote text-danger">{error}</p>}
      <ul className="overflow-hidden rounded-card bg-surface shadow-card lg:grid lg:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] lg:gap-3.5 lg:overflow-visible lg:rounded-none lg:bg-transparent lg:shadow-none">
        {steps.onHome.map((step) => {
          const row = setup.rows[step];
          return (
            <li key={step} className="ms-4 flex items-center gap-1 border-separator pe-1.5 [&+&]:border-t-[0.5px] lg:relative lg:ms-0 lg:items-stretch lg:rounded-card lg:bg-surface lg:pe-0 lg:shadow-card lg:[&+&]:border-t-0">
              <StepAction row={row} press={ROW_PRESS} className="-ms-4 flex min-w-0 flex-1 items-center gap-3 py-3 ps-4 text-start disabled:opacity-50 lg:ms-0 lg:flex-col lg:items-start lg:gap-2 lg:p-4">
                <StepBody row={row} card />
              </StepAction>
              <button
                type="button"
                aria-label={`${t.home.hideTip}: ${row.title}`}
                title={t.home.hideTip}
                onClick={() => close(() => setup.setHidden(step, true))}
                className="sd-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3 [--sd-press-bg:var(--sd-fill)] [--sd-press-ink:var(--sd-ink)] lg:absolute lg:end-2.5 lg:top-2.5 lg:h-7 lg:w-7 lg:bg-fill lg:text-ink-2"
              >
                <Icon name="close" size={14} weight={2.4} />
              </button>
            </li>
          );
        })}
      </ul>
      {setup.windows}
    </section>
  );
}
