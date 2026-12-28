/**
 * The browser half of a passkey (Face ID / fingerprint / phone PIN). Browser only.
 * The server makes the "challenge" (passkey-actions.ts start…); these functions ask the phone
 * or computer to sign it; the server checks the answer (finish…). Nothing secret passes here:
 * the passkey's private part never leaves the device's secure chip / password manager.
 */
import type { PasskeyCredentialJson } from "@/lib/auth/passkey-types";

/** Why a passkey step stopped in the browser. "cancelled" = the person closed the Face ID prompt (show nothing). */
export type PasskeyBrowserError = "unsupported" | "cancelled" | "failed";

export class PasskeyError extends Error {
  constructor(readonly reason: PasskeyBrowserError) {
    super(reason);
  }
}

type JsonCapablePkc = typeof PublicKeyCredential & {
  parseCreationOptionsFromJSON?: (o: unknown) => PublicKeyCredentialCreationOptions;
  parseRequestOptionsFromJSON?: (o: unknown) => PublicKeyCredentialRequestOptions;
};

/** True when this browser can use passkeys at all (secure page + WebAuthn with JSON helpers). */
export function passkeysSupported(): boolean {
  if (typeof window === "undefined" || !window.isSecureContext) return false;
  const pkc = window.PublicKeyCredential as JsonCapablePkc | undefined;
  return Boolean(pkc?.parseCreationOptionsFromJSON && pkc.parseRequestOptionsFromJSON);
}

/** True when this device itself can make a passkey with Face ID / fingerprint / PIN (for the "next time?" offer). */
export async function deviceCanMakePasskey(): Promise<boolean> {
  if (!passkeysSupported()) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function toJson(credential: Credential | null): PasskeyCredentialJson {
  const c = credential as (PublicKeyCredential & { toJSON?: () => PasskeyCredentialJson }) | null;
  if (!c?.toJSON) throw new PasskeyError("failed");
  return c.toJSON();
}

function wrapError(e: unknown): PasskeyError {
  if (e instanceof PasskeyError) return e;
  // NotAllowedError = the person cancelled or the prompt timed out; AbortError = we cancelled it.
  const name = e instanceof DOMException ? e.name : "";
  return new PasskeyError(name === "NotAllowedError" || name === "AbortError" ? "cancelled" : "failed");
}

/** Log in: ask the device to sign the server's challenge. Throws PasskeyError. */
export async function runPasskeyGet(options: Record<string, unknown>, signal?: AbortSignal): Promise<PasskeyCredentialJson> {
  if (!passkeysSupported()) throw new PasskeyError("unsupported");
  const pkc = PublicKeyCredential as JsonCapablePkc;
  try {
    const publicKey = pkc.parseRequestOptionsFromJSON!(options);
    return toJson(await navigator.credentials.get({ publicKey, signal }));
  } catch (e) {
    throw wrapError(e);
  }
}

/** Add a passkey: ask the device to make one for the server's challenge. Throws PasskeyError. */
export async function runPasskeyCreate(options: Record<string, unknown>, signal?: AbortSignal): Promise<PasskeyCredentialJson> {
  if (!passkeysSupported()) throw new PasskeyError("unsupported");
  const pkc = PublicKeyCredential as JsonCapablePkc;
  try {
    const publicKey = pkc.parseCreationOptionsFromJSON!(options);
    return toJson(await navigator.credentials.create({ publicKey, signal }));
  } catch (e) {
    throw wrapError(e);
  }
}
