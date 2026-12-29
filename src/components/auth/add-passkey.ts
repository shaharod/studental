"use client";
/** Makes a passkey on this device and saves it (Account Settings → Passkeys, and the "next time?" offer). */
import { describeDevice } from "@/lib/email/new-login";
import { PasskeyError, runPasskeyCreate } from "@/lib/auth/webauthn-browser";
import type { PasskeyResult } from "@/lib/auth/passkey-types";
import { finishAddPasskey, startAddPasskey } from "@/server/auth/passkey-actions";
import { en } from "@/lib/i18n/messages/auth";

/** "cancelled" = the person closed the Face ID prompt (show nothing). */
export async function addPasskeyHere(tryAgain: string = en.tryAgain): Promise<PasskeyResult | "cancelled"> {
  const start = await startAddPasskey();
  if (!start.ok) return start;
  try {
    const credential = await runPasskeyCreate(start.options);
    return await finishAddPasskey(start.challengeId, credential, describeDevice(navigator.userAgent));
  } catch (e) {
    if (e instanceof PasskeyError && e.reason === "cancelled") return "cancelled";
    return { ok: false, error: tryAgain };
  }
}
