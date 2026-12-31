"use client";
/**
 * Offline changes (O2): tells the "N changes waiting to send" sign how many patient name / phone
 * changes on this device the server doesn't have yet (the store's unsent marks). Lives in the
 * booking-requests inbox, which is on every page, so the count is right on any page after a reload.
 * It only reads the marks (opens the store briefly); the sync itself stays with useLocalPatients.
 */
import { useEffect } from "react";
import { useConnection } from "@/components/offline/connection";
import { useDeviceKey } from "@/components/devices/device-key";
import { useOutbox } from "@/components/offline/outbox";
import { countUnsent, PATIENTS_UNSENT_EVENT } from "@/lib/patients/local-store";

export function PatientsWaitingReporter({ dbName, userId }: { dbName: string; userId: string }) {
  const { reportWaiting } = useOutbox();
  const { online } = useConnection();
  const { phoneBrowser, namesOn } = useDeviceKey();
  useEffect(() => {
    if (phoneBrowser !== false || !namesOn) return; // codes only: on Android these marks are the installed app's
    let seq = 0;
    const read = async () => {
      const mine = ++seq;
      const n = await countUnsent(dbName, userId);
      if (mine === seq) reportWaiting("patients", n);
    };
    void read();
    window.addEventListener(PATIENTS_UNSENT_EVENT, read);
    return () => {
      seq++;
      window.removeEventListener(PATIENTS_UNSENT_EVENT, read);
    };
  }, [dbName, userId, online, reportWaiting, phoneBrowser, namesOn]);
  return null;
}
