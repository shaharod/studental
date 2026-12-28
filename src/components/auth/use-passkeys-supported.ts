"use client";
/** True once we know this browser can use passkeys (false on the server and before the page starts). */
import { useSyncExternalStore } from "react";
import { passkeysSupported } from "@/lib/auth/webauthn-browser";

const noSubscribe = () => () => {};

export function usePasskeysSupported(): boolean {
  return useSyncExternalStore(noSubscribe, passkeysSupported, () => false);
}
