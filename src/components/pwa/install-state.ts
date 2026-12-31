"use client";
/**
 * Browser-side install state, shared by the tip on Home, the guide and the Account page.
 *
 *  - Android/Chrome sends a "you can install this" event (beforeinstallprompt) once,
 *    soon after the page opens. We keep it, so an "Install app" button can use it later.
 *  - "Installed" = the app is running from the home screen (its own window).
 */
import { useSyncExternalStore } from "react";
import { installPlatform, isMobile, isPhoneBrowser, type InstallPlatform } from "@/lib/pwa/platform";

/** Chrome's install event (not in TypeScript's built-in list). */
export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let listening = false;

/** Called once by <PwaSetup>, as early as possible. */
export function startListening() {
  if (listening) return;
  listening = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we show our own button instead of Chrome's mini bar
    deferredPrompt = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });
}

/** Opens Chrome's install window. Returns true if the user installed. */
export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const event = deferredPrompt;
  deferredPrompt = null;
  notify();
  await event.prompt();
  return (await event.userChoice).outcome === "accepted";
}

/** True while Chrome lets us show its install window. */
export function useCanPromptInstall(): boolean {
  return useSyncExternalStore(subscribe, () => deferredPrompt !== null, () => false);
}

/** True when running as the installed app (from the home screen). */
export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true // older iPhones
  );
}

export function useIsStandalone(): boolean {
  return useSyncExternalStore(subscribe, isStandalone, () => false);
}

export function usePlatform(): InstallPlatform | null {
  return useSyncExternalStore(
    subscribe,
    () => installPlatform(navigator.userAgent, navigator.maxTouchPoints),
    () => null, // unknown on the server
  );
}

/** A phone browser (patient codes only)? null = not known yet (on the server, and for the page's first moment). */
export function usePhoneBrowser(installedMark: string): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => isPhoneBrowser({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints, standalone: isStandalone(), installedMark }),
    () => null,
  );
}

/** True on a phone or tablet (false on the server and on computers). */
export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, () => isMobile(navigator.userAgent, navigator.maxTouchPoints), () => false);
}
