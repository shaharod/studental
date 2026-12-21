"use client";
/**
 * Push notifications (N1): once per app start, make sure this device's notifications belong to the
 * person logged in now. Another person's (they logged in here after the first one) are turned off;
 * mine are told to the server again, quietly. Shows nothing. Logic: checkOwner in src/lib/push/client.ts.
 */
import { useEffect } from "react";
import { checkOwner, pushSupported } from "@/lib/push/client";

/** Checked once per app start (a full page load starts the app again) and per person. */
let checkedFor: string | null = null;

export function PushOwnerCheck({ userId, ownerKey }: { userId: string; ownerKey: string }) {
  useEffect(() => {
    if (checkedFor === userId || !pushSupported()) return;
    checkedFor = userId;
    void checkOwner(userId, ownerKey);
  }, [userId, ownerKey]);
  return null;
}
