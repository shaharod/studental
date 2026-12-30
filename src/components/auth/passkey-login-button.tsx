"use client";
/**
 * "Log In with Passkey" on the login page (Revision 4 step 2): Face ID, fingerprint or the
 * phone's PIN instead of the password. Hidden where the browser can't do passkeys.
 */
import { useState } from "react";
import { AuthButton } from "@/components/auth/auth-parts";
import { Icon } from "@/components/ui/icons";
import { FormError } from "@/components/ui/form";
import { PasskeyError, runPasskeyGet } from "@/lib/auth/webauthn-browser";
import { finishPasskeyLogin, startPasskeyLogin } from "@/server/auth/passkey-actions";
import { usePasskeysSupported } from "./use-passkeys-supported";
import { useT } from "@/lib/i18n/client";


export function PasskeyLoginButton({ joinToken }: { joinToken?: string }) {
  const supported = usePasskeysSupported();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!supported) return null;

  async function logIn() {
    setBusy(true);
    setError(undefined);
    try {
      const start = await startPasskeyLogin();
      if (!start.ok) return setError(start.error);
      const credential = await runPasskeyGet(start.options);
      // On success the server sends the browser on (a redirect); only errors come back.
      const result = await finishPasskeyLogin(start.challengeId, credential, joinToken);
      if (!result.ok) setError(result.error);
    } catch (e) {
      // Closing the Face ID prompt is not an error.
      if (!(e instanceof PasskeyError && e.reason === "cancelled")) setError(t.auth.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <AuthButton onClick={logIn} disabled={busy}>
        {busy ? "…" : <><Icon name="faceId" size={22} />{t.auth.passkey.logIn}</>}
      </AuthButton>
      <p className="text-center text-footnote text-ink-2">{t.auth.passkey.how}</p>
      <FormError message={error} />
      <div className="flex items-center gap-3 pt-2 text-footnote text-ink-2" aria-hidden>
        <span className="flex-1 border-t-[0.5px] border-separator" />
        {t.auth.passkey.or}
        <span className="flex-1 border-t-[0.5px] border-separator" />
      </div>
    </div>
  );
}
