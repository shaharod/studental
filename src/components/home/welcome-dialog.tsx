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
      <Dialog title="Log In with a Passkey Next Time?" onClose={() => !busy && notNow()}>
        <div className="flex flex-col gap-4 text-sm">
          <p>Use Face ID, fingerprint or your phone&apos;s PIN instead of your password and an emailed code.</p>
          <p className="text-zinc-600 dark:text-zinc-400">You can change this any time in Account Settings → Passkeys.</p>
          {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button onClick={notNow} disabled={busy}>Not Now</Button>
            <Button variant="primary" onClick={turnOn} disabled={busy}>{busy ? "…" : "Turn On"}</Button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="Welcome!" onClose={closeWelcome}>
      <div className="flex flex-col gap-4">
        <p className="text-sm">This app holds sensitive information (patient names and procedures).</p>
        <Button variant="primary" onClick={closeWelcome}>OK</Button>
      </div>
    </Dialog>
  );
}
