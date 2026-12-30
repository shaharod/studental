"use client";
/** Setup tips closed with × that belong to this device (installing, notifications), so not saved on the account. */
import { useSyncExternalStore } from "react";

const KEYS = { install: "sd_install_tip_hidden", notifications: "sd_notifications_tip_hidden" } as const;
export type DeviceTip = keyof typeof KEYS;
const listeners = new Set<() => void>();

export function setDeviceTipHidden(tip: DeviceTip, hidden: boolean) {
  if (hidden) localStorage.setItem(KEYS[tip], "1");
  else localStorage.removeItem(KEYS[tip]);
  listeners.forEach((l) => l());
}

export function useDeviceTipHidden(tip: DeviceTip): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => localStorage.getItem(KEYS[tip]) !== null,
    () => false,
  );
}
