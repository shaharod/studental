"use client";
/**
 * A new version of the Privacy Policy and Terms (L3): shown over the app until accepted (the
 * acceptance is saved with the version and the time). Accounts made before consent existed see it once.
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

export function ConsentGate({ privacyHref, termsHref }: { privacyHref: string; termsHref: string }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!open) return null;
  const accept = async () => {
    setBusy(true);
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
          <Link href={privacyHref} target="_blank" className="text-accent">{t.legal.privacy}</Link>
          {t.legal.and}
          <Link href={termsHref} target="_blank" className="text-accent">{t.legal.terms}</Link>
          {t.legal.consentAfter}
        </p>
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
