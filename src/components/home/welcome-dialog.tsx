"use client";
/**
 * Stage E1: the welcome message, shown on Home once right after each login (not every time the app opens,
 * so it gets read). It reminds the user that the app holds sensitive information.
 *
 * OK (or closing the window) removes "?welcome=1" from the address, so a refresh doesn't show it again.
 * Revision 4 step 2: after a password login, OK is followed by "Log In with a Passkey Next Time?"
 * when this device can make one, hasn't made one here, and Not Now wasn't chosen in the last
 * auth.passkey.offerAgainDays days (remembered in localStorage).
 */
import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { addPasskeyHere } from "@/components/auth/add-passkey";
import { Button, Dialog } from "@/components/ui/dialog";
import { ROUTES } from "@/lib/auth/routes";
import { deviceCanMakePasskey } from "@/lib/auth/webauthn-browser";

type Offer = { offerDismissKey: string; offerAgainDays: number };
/** localStorage value: "added" (a passkey was made here) or the time of Not Now (ms). */
const ADDED = "added";

function offerWanted(o: Offer): boolean {
  try {
    const v = localStorage.getItem(o.offerDismissKey);
    if (v === ADDED) return false;
    const at = Number(v);
    return !v || !(Date.now() - at < o.offerAgainDays * 86_400_000);
  } catch {
    return false;
  }
}

function remember(o: Offer, value: string) {
  try {
    localStorage.setItem(o.offerDismissKey, value);
  } catch {
    // Private mode etc.: it just asks again next time.
  }
}

export function WelcomeDialog({ passkeyOffer }: { passkeyOffer: Offer | null }) {
  const t = useT();
  const [step, setStep] = useState<"welcome" | "offer" | "done">("welcome");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (step === "done") return null;

  async function closeWelcome() {
    window.history.replaceState(null, "", ROUTES.home);
    if (passkeyOffer && offerWanted(passkeyOffer) && (await deviceCanMakePasskey())) setStep("offer");
    else setStep("done");
  }

  function notNow() {
    if (passkeyOffer) remember(passkeyOffer, String(Date.now()));
    setStep("done");
  }

  async function turnOn() {
    if (!passkeyOffer) return;
    setBusy(true);
    setError(undefined);
    const r = await addPasskeyHere();
    setBusy(false);
    if (r === "cancelled") return;
    if (!r.ok) return setError(r.error);
    remember(passkeyOffer, ADDED);
    setStep("done");
  }

  if (step === "offer") {
    return (
      <Dialog title={t.home.passkeyTitle} onClose={() => !busy && notNow()}>
        <div className="flex flex-col gap-4 text-sm">
          <p>{t.home.passkeyText}</p>
          <p className="text-ink-2">You can change this any time in Account Settings → Passkeys.</p>
          {error && <p role="alert" className="text-danger">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="plain" onClick={notNow} disabled={busy}>{t.home.notNow}</Button>
            <Button variant="filled" onClick={turnOn} disabled={busy}>{busy ? "…" : t.home.turnOn}</Button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={t.home.welcomeTitle} onClose={closeWelcome}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">{t.home.welcomeText}</p>
        <Button variant="filled" onClick={closeWelcome}>{t.common.ok}</Button>
      </div>
    </Dialog>
  );
}
