"use client";
/**
 * Device keys (Revision 4): the client side. STAND-IN: Tab B replaces the body (the shape of `DeviceKey` stays).
 *
 * One provider in the (app) layout. On start it opens (or makes) THIS device's key pair from IndexedDB, asks the
 * server about this device and, if approved, unwraps the data key into memory. First device: sets itself up silently.
 */
import { createContext, useContext, type ReactNode } from "react";
import type { DeviceRequest, PublicKeyText } from "@/lib/devices/types";

export type DeviceKeyStatus =
  | { kind: "loading" }
  | { kind: "ready"; dataKey: CryptoKey; keyVersion: number; deviceId: string }
  | { kind: "needsApproval" } // show "Add This Device" (names show as codes until then)
  | { kind: "removed" } // removed from another device: local names wiped, logging out
  | { kind: "error"; message: string };

export type DeviceKey = {
  status: DeviceKeyStatus;
  /** This device's public key (for the QR code / short code). null while loading. */
  publicKey: PublicKeyText | null;
  /** New device: start an approval request; resolves with what the QR code / short code need. */
  startApproval(): Promise<{ ok: true; requestId: string; expiresAt: string; qr: string; code: string } | { ok: false; error: string }>;
  /** New device: check once whether it was approved (the screen calls this every approvalCheckSec). */
  checkApproved(): Promise<boolean>;
  /** Approving device: approve a request found by QR text or typed short code. */
  approve(request: DeviceRequest): Promise<{ ok: true } | { ok: false; error: string }>;
  /** Approving device: find my open request matching a typed short code / scanned QR text (checks the key matches). */
  findRequest(input: { code: string } | { qr: string }): Promise<{ ok: true; request: DeviceRequest } | { ok: false; error: string }>;
  /** Remove another device: changes the data key and re-locks every name. */
  removeDevice(deviceId: string): Promise<{ ok: true } | { ok: false; error: string }>;
};

const Ctx = createContext<DeviceKey | null>(null);

export function DeviceKeyProvider({ children }: { userId: string; children: ReactNode }) {
  const notBuilt = async () => ({ ok: false as const, error: "Not built yet." });
  const value: DeviceKey = {
    status: { kind: "loading" },
    publicKey: null,
    startApproval: notBuilt,
    checkApproved: async () => false,
    approve: notBuilt,
    findRequest: notBuilt,
    removeDevice: notBuilt,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDeviceKey(): DeviceKey {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDeviceKey outside DeviceKeyProvider");
  return v;
}
