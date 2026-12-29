"use client";
/**
 * Account Settings → Language: English / עברית, and (Hebrew only) "Address Me As": male / female /
 * not chosen (neutral wording). Saved on the profile, so every device follows.
 */
import { useState, useTransition } from "react";
import { Card, CardRow } from "@/components/ui/card";
import { CheckIcon } from "@/components/ui/icons";
import { useAddressAs, useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/types";
import { setMyLanguage } from "@/server/i18n/actions";
import { SettingsError, SettingsText } from "./settings-parts";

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
  const tick = (on: boolean) => (on ? <span className="text-accent"><CheckIcon /></span> : undefined);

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
          <SettingsText>{L.addressAs}</SettingsText>
          <Card>
            {(["m", "f", ""] as const).map((a) => (
              <CardRow
                key={a || "n"}
                label={a === "m" ? L.male : a === "f" ? L.female : L.notChosen}
                value={tick((addressAs ?? "") === a)}
                onClick={pending || (addressAs ?? "") === a ? undefined : () => save(null, a)}
              />
            ))}
          </Card>
          <SettingsText below>{L.addressAsHint}</SettingsText>
        </>
      )}
      {error && <SettingsError inset>{error}</SettingsError>}
    </>
  );
}
