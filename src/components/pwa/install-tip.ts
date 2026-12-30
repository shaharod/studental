"use client";
/** Home's "Install the App" tip hidden for good on this device (installing is per device, so not on the account). */
import { useSyncExternalStore } from "react";

const KEY = "sd_install_tip_hidden";
const listeners = new Set<() => void>();

export function hideInstallTip() {
  localStorage.setItem(KEY, "1");
  listeners.forEach((l) => l());
}

export function useInstallTipHidden(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => localStorage.getItem(KEY) !== null,
    () => false,
  );
}
