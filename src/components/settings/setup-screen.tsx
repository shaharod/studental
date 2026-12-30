"use client";
/**
 * Account Settings → Finish Setting Up: whether Home shows the section, and every setup step not done yet,
 * those closed with × on Home too (marked, with a button that puts them back). A tap does the same as on Home.
 */
import { useState } from "react";
import { StepAction, StepBody, useSetupSteps, type SetupProps } from "@/components/home/use-setup-steps";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { buttonClass, ROW_PRESS } from "@/components/ui/button";
import { Card, CardRow } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icons";
import { Switch } from "@/components/ui/switch";
import type { ActionResult } from "@/lib/calendar/types";
import { useT } from "@/lib/i18n/client";
import { SettingsError, SettingsText } from "./settings-parts";

export function SetupScreen({ from, ...props }: SetupProps & { from?: string }) {
  const t = useT();
  const S = t.settings.setup;
  const { guard } = useNeedsInternet();
  const setup = useSetupSteps(props, from);
  const { steps } = setup;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(change: () => Promise<ActionResult>) {
    setBusy(true);
    setError(null);
    const r = await change();
    if (!r.ok) setError(r.error);
    setBusy(false);
  }

  return (
    <>
      <Card>
        <CardRow
          label={<span id="setup-on-home">{S.showOnHome}</span>}
          value={<Switch on={!setup.sectionHidden} onClick={() => run(() => setup.setSectionHidden(!setup.sectionHidden))} labelledBy="setup-on-home" {...guard(S.showOnHome, busy)} />}
        />
      </Card>
      <SettingsText below>{S.showOnHomeHint}</SettingsText>
      {error && <SettingsError inset>{error}</SettingsError>}
      {steps && (
        <section aria-labelledby="setup-steps" className="flex flex-col gap-2">
          <h2 id="setup-steps" className="px-3.5 text-footnote font-medium text-ink-2">{t.home.setupDone(steps.done, steps.total)}</h2>
          <Card>
            {steps.toDo.length === 0 ? (
              <EmptyState icon={<Icon name="check" />} title={S.allDone} />
            ) : (
              <ul>
                {steps.toDo.map((step) => {
                  const row = setup.rows[step];
                  const hidden = setup.isHidden(step);
                  return (
                    <li key={step} className="ms-4 flex items-center gap-2 border-separator pe-3 [&+&]:border-t-[0.5px]">
                      <StepAction row={row} press={ROW_PRESS} className="-ms-4 flex min-w-0 flex-1 items-center gap-3 py-3 ps-4 text-start disabled:opacity-50">
                        <StepBody row={row} mark={hidden ? S.hiddenFromHome : undefined} />
                      </StepAction>
                      {hidden && (
                        <button
                          type="button"
                          aria-label={`${S.showOnHome}: ${row.title}`}
                          title={S.showOnHome}
                          onClick={() => run(() => setup.setHidden(step, false))}
                          className={`${buttonClass("tinted", "small")} shrink-0 self-center!`}
                          {...guard(`${S.showOnHome}: ${row.title}`, busy)}
                        >
                          <span className="sd-press-text">{S.show}</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </section>
      )}
      {setup.windows}
    </>
  );
}
