"use client";
/**
 * A new version of the Privacy Policy and Terms (L3): shown over the app until accepted (the
 * acceptance is saved with the version and the time). Accounts made before consent existed see it once.
 * While patient names are off (config patients.namesOn) a box has to be ticked first: no patient details in the app.
 * The first time names are back on, my devices are listed first (`reviewDevices`): names will show on all of them.
 * It can't be closed without answering: the other choice is to log out.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { acceptLegal } from "@/server/auth/account-actions";
import { signOut } from "@/server/auth/actions";
import { useT } from "@/lib/i18n/client";

export function ConsentGate({
  privacyHref,
  termsHref,
  namesOn,
  reviewDevices,
  devicesHref,
}: {
  privacyHref: string;
  termsHref: string;
  namesOn: boolean;
  /** My devices to check before names are used again; null = nothing to check; "failed" = they couldn't be loaded (no accepting then). */
  reviewDevices: string[] | "failed" | null;
  devicesHref: string;
}) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [ticked, setTicked] = useState(false);
  const rule = reviewDevices ? t.legal.devicesRule : namesOn ? null : t.legal.noDetailsRule;
  if (!open) return null;
  const accept = async () => {
    if (reviewDevices === "failed") {
      setError(t.common.serverUnreachable);
      return router.refresh(); // loads the list again
    }
    if (rule && !ticked) return setError(t.legal.tickFirst);
    setBusy(true);
    setError(undefined);
    const result = await acceptLegal();
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setOpen(false);
    router.refresh();
  };
  return (
    <Dialog title={t.legal.consentTitle} onClose={() => {}} narrow>
      <div className="flex flex-col gap-4">
        <p className="text-subhead text-ink-2">
          {t.legal.consentBefore}
          <Link href={privacyHref} target="_blank" className="text-link">{t.legal.privacy}</Link>
          {t.legal.and}
          <Link href={termsHref} target="_blank" className="text-link">{t.legal.terms}</Link>
          {t.legal.consentAfter}
        </p>
        {Array.isArray(reviewDevices) && (
          <section className="flex flex-col gap-2 text-subhead text-ink">
            <h3 className="font-semibold">{t.legal.devicesTitle}</h3>
            <p className="text-ink-2">{t.legal.devicesText}</p>
            <ul className="flex list-disc flex-col gap-0.5 ps-5">
              {reviewDevices.map((name, i) => <li key={i}>{name}</li>)}
            </ul>
            <Link href={devicesHref} className="text-link">{t.legal.devicesOpen}</Link>
          </section>
        )}
        {rule && (
          <label className="flex items-start gap-2.5 text-subhead text-ink">
            <input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} className="mt-0.5 size-4.5 shrink-0 accent-accent" />
            <span>{rule}</span>
          </label>
        )}
        <FormError message={error} />
        <div className="flex flex-col gap-2">
          <Button variant="filled" onClick={accept} disabled={busy}>{busy ? "…" : t.legal.accept}</Button>
          <form action={signOut}>
            <Button type="submit" variant="tinted" className="w-full">{t.legal.logOut}</Button>
          </form>
        </div>
      </div>
    </Dialog>
  );
}
