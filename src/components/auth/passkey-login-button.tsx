"use client";
/**
 * "Log In with Passkey" on the login page (Revision 4 step 2): Face ID, fingerprint or the
 * phone's PIN instead of the password. Hidden where the browser can't do passkeys.
 */
import { useState } from "react";
import { FormError } from "@/components/ui/form";
import { PasskeyError, runPasskeyGet } from "@/lib/auth/webauthn-browser";
import { finishPasskeyLogin, startPasskeyLogin } from "@/server/auth/passkey-actions";
import { usePasskeysSupported } from "./use-passkeys-supported";

const TRY_AGAIN = "That didn't work. Please try again.";

export function PasskeyLoginButton({ joinToken }: { joinToken?: string }) {
  const supported = usePasskeysSupported();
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
      if (!(e instanceof PasskeyError && e.reason === "cancelled")) setError(TRY_AGAIN);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={logIn}
        disabled={busy}
        className="rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {busy ? "…" : "Log In with Passkey"}
      </button>
      <p className="text-center text-xs text-zinc-600 dark:text-zinc-400">Face ID, fingerprint or your phone&apos;s PIN</p>
      <FormError message={error} />
      <div className="flex items-center gap-3 text-xs text-zinc-500" aria-hidden>
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
        or
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}
