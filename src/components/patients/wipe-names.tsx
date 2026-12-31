"use client";
/**
 * On the login pages while patient names are off (config patients.namesOn): names saved here by accounts that are
 * logged out now are deleted too. (Inside the app, components/devices/device-key.tsx does it.)
 */
import { useEffect } from "react";
import { wipeAllPatientStores } from "@/lib/patients/local-store";

export function WipeNames({ dbName }: { dbName: string }) {
  useEffect(() => void wipeAllPatientStores(dbName), [dbName]);
  return null;
}
