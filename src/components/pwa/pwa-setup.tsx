"use client";
/**
 * Runs once when the app opens (on every page, logged in or not, except the patients' public
 * booking page /b/…: patients get no install prompt and no service worker from us):
 *  1. Starts the offline helper (service worker). Only in the real (built) app: in
 *     development it would keep old code around. Phones allow it only over https.
 *  2. Listens for Android's "you can install this" event.
 *  3. In the installed app, asks the phone to keep our data (the on-device patient list)
 *     instead of clearing it when space runs low.
 */
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isPublicPath } from "@/lib/auth/routes";
import { PWA_PATHS } from "@/lib/pwa/paths";
import { isStandalone, startListening } from "./install-state";

export function PwaSetup() {
  const isPublic = isPublicPath(usePathname());
  useEffect(() => {
    if (isPublic) return;
    startListening();
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register(PWA_PATHS.serviceWorker, { scope: "/", updateViaCache: "none" }).catch(() => {
        // Not available (e.g. plain http on home Wi-Fi). The app works without it.
      });
    }
    if (isStandalone()) void requestKeepData();
  }, [isPublic]);
  return null;
}

/** Ask the browser not to clear our stored data. Returns whether it's protected now. */
export async function requestKeepData(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
