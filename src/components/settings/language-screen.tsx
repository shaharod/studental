"use client";
/**
 * Account Settings → Language: English / עברית, and (Hebrew only) "Address Me As": male / female /
 * not chosen (neutral wording). Saved on the profile, so every device follows.
 */
import { useState, useTransition } from "react";
import { Card, CardRow } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { useAddressAs, useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/types";
import { setMyLanguage } from "@/server/i18n/actions";
import { SettingsError, SettingsText } from "./settings-parts";

const NOT_CHOSEN = "none";

export function LanguageScreen({ locales }: { locales: Locale[] }) {
  const t = useT();
  const locale = useLocale();
  const addressAs = useAddressAs();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const L = t.settings.language;

  const save = (nextLocale: string | null, nextAddress: string | null) =>
    start(async () => {
      setError(null);
      const res = await setMyLanguage(nextLocale, nextAddress);
      if (!res.ok) setError(res.error);
    });
  const tick = (on: boolean) => (on ? <span className="text-link"><Icon name="check" weight={2.2} /></span> : undefined);

  return (
    <>
      <Card>
        {locales.map((l) => (
          <CardRow
            key={l}
            label={<span lang={l} dir={l === "he" ? "rtl" : "ltr"}>{l === "he" ? L.hebrew : L.english}</span>}
            value={tick(l === locale)}
            onClick={pending || l === locale ? undefined : () => save(l, null)}
          />
        ))}
      </Card>
      {locale === "he" && (
        <>
          <Segmented
            label={L.addressAs}
            value={addressAs ?? NOT_CHOSEN}
            options={[
              { value: "m", label: L.male },
              { value: "f", label: L.female },
              { value: NOT_CHOSEN, label: L.notChosen },
            ]}
            onChange={(a) => !pending && a !== (addressAs ?? NOT_CHOSEN) && save(null, a === NOT_CHOSEN ? "" : a)}
          />
          <SettingsText below>{L.addressAsHint}</SettingsText>
        </>
      )}
      {error && <SettingsError inset>{error}</SettingsError>}
    </>
  );
}
