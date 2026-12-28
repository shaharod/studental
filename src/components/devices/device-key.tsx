"use client";
/**
 * Device keys (Revision 4): the client side. One provider around every logged-in screen.
 *
 * On start it opens (or makes) THIS device's key pair from IndexedDB, asks the server about this device and:
 *   - first device of the account: makes the data key, locks it for itself, registers (silent, no screen);
 *   - an approved device: opens its locked copy of the data key into memory (and keeps the LOCKED copy for offline);
 *   - a device the account doesn't know yet: "needs approval" (names show as codes until another device approves it);
 *   - a device removed from another device: forgets the names on it and logs out.
 *
 * The data key is only ever in memory here. The private key can't be exported, even by this code.
 * The approving device never trusts a public key from the server unless it matches the QR code or the typed code.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { openDB, type IDBPDatabase } from "idb";
import type { DeviceClientSettings } from "@/lib/calendar/types";
import { KEY_CHANGED_ERROR, type DeviceRequest, type PublicKeyText, type ThisDeviceState, type WrappedKey } from "@/lib/devices/types";
import {
  newDataKey,
  keyProof,
  newDeviceKeyPair,
  parseQrText,
  parseShortCode,
  publicKeyText,
  qrText,
  shortCode,
  unwrapDataKey,
  wrapDataKey,
  type CodeFormat,
} from "@/lib/devices/device-crypto";
import { describeDevice } from "@/lib/email/new-login";
import { lockDetails, unlockDetails } from "@/lib/patients/sync-crypto";
import { wipeDue, wipePatientStore } from "@/lib/patients/local-store";
import { clearOutboxOnLogout } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { signOut } from "@/server/auth/actions";
import {
  approveDevice,
  getThisDevice,
  listDeviceRequests,
  listMyDevices,
  registerFirstDevice,
  removeDeviceAndRotate,
  requestDeviceApproval,
} from "@/server/devices/actions";
import { listPatientDetails } from "@/server/patients/sync-actions";

export type DeviceKeyStatus =
  | { kind: "loading" }
  // proof: shows the server this device holds the data key (sent with every change of keys or names)
  | { kind: "ready"; dataKey: CryptoKey; keyVersion: number; deviceId: string; proof: string }
  | { kind: "needsApproval" } // show "Add This Device" (names show as codes until then)
  | { kind: "removed" } // removed from another device: local names wiped, logging out
  | { kind: "error"; message: string };

/** Something the screens show once (then dismissNotice). */
export type DeviceNotice = { kind: "unknownRemoved"; count: number };

export type DeviceKey = {
  status: DeviceKeyStatus;
  /** e.g. an unknown device was found on my list (no valid seal) and removed. */
  notice: DeviceNotice | null;
  dismissNotice(): void;
  /** Lost every device: this device (needs approval) becomes my only device with a new data key. Names saved before are deleted. */
  startOver(): Promise<{ ok: true } | { ok: false; error: string }>;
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
  /** Ask the server about this device again (e.g. a save said the data key changed on another device). */
  recheck(): void;
};

/** What the provider needs from the central config (sent by the layout). */
export type DeviceKeySettings = {
  devices: DeviceClientSettings;
  /** config devices.localDbName: where this device's key pair is kept (user id appended). */
  keyDbName: string;
  /** config patients.localDbName: the names on this device (wiped when this device is removed). */
  patientsDbName: string;
  /** config patients.wipeWaitMs: how long a wipe waits for other open copies to let go. */
  wipeWaitMs: number;
  /** Ask the server about this device this often (seconds) while the app is in front: notices removal / key change. */
  recheckSec: number;
};

const SOMETHING_WRONG = "Something went wrong. Please try again.";
const NOT_READY = "This device isn't added yet.";
const NO_REQUEST = "No device is waiting with that code. Check the code on the new device, or start again there.";
const NO_QR = "That isn't a Studental device code.";
const NO_CONNECTION = "Couldn't reach the server. Check your connection and try again.";
const UNREADABLE_NAMES = "Some patient names couldn't be unlocked on this device, so the key wasn't changed. Please try again later.";

const PAIR = "pair"; // { privateKey: CryptoKey (not extractable), publicKey: PublicKeyText }
const CACHE = "cache"; // { deviceId, keyVersion, wrapped }: the LOCKED data key, for offline starts
const STORE = "keys";

type StoredPair = { privateKey: CryptoKey; publicKey: PublicKeyText };
type Cached = { deviceId: string; keyVersion: number; wrapped: WrappedKey };

function openKeyDb(name: string, userId: string): Promise<IDBPDatabase> {
  const opened: Promise<IDBPDatabase> = openDB(`${name}-${userId}`, 1, {
    upgrade(db) {
      db.createObjectStore(STORE);
    },
    // Another tab deletes it (this device was removed): let go, so the delete isn't blocked.
    blocking() {
      void opened.then((db) => db.close());
    },
  });
  return opened;
}

function deleteDb(name: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve();
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

/** This device's name for the device list, e.g. "Safari on iPhone". */
function deviceName(maxLength: number): string {
  return describeDevice(typeof navigator === "undefined" ? "" : navigator.userAgent).slice(0, maxLength);
}

const Ctx = createContext<DeviceKey | null>(null);

export function DeviceKeyProvider({ userId, settings, children }: { userId: string; settings: DeviceKeySettings; children: ReactNode }) {
  // Plain values only: the layout sends a NEW settings object on every server refresh.
  const { keyDbName, patientsDbName, recheckSec, wipeWaitMs } = settings;
  const { codeChars, codeGroup, codeAlphabet, nameMaxLength } = settings.devices;
  const format: CodeFormat = useMemo(() => ({ codeChars, codeGroup, codeAlphabet }), [codeChars, codeGroup, codeAlphabet]);

  const [status, setStatus] = useState<DeviceKeyStatus>({ kind: "loading" });
  const [publicKey, setPublicKey] = useState<PublicKeyText | null>(null);
  const pair = useRef<StoredPair | null>(null);
  const db = useRef<IDBPDatabase | null>(null);
  // The status as the async jobs below see it (state is a step behind inside a callback).
  const current = useRef<DeviceKeyStatus>({ kind: "loading" });
  const set = useCallback((s: DeviceKeyStatus) => {
    current.current = s;
    setStatus(s);
  }, []);

  /**
   * Removed on another device: forget the names and this device's key here, then log out. The names' wipe is
   * flagged first and waits until it's really done; if it can't finish, the next start finishes it.
   */
  const leave = useCallback(async () => {
    set({ kind: "removed" });
    db.current?.close();
    db.current = null;
    await wipePatientStore(patientsDbName, userId, wipeWaitMs);
    await deleteDb(`${keyDbName}-${userId}`);
    try {
      await turnOffOnLogout();
      await clearOutboxOnLogout();
      await wipeOfflineData();
    } finally {
      await signOut(); // redirects to the login page
    }
  }, [set, patientsDbName, keyDbName, userId, wipeWaitMs]);

  /** Opens the locked data key and becomes "ready" (and keeps the locked copy for offline). */
  const open = useCallback(
    async (c: Cached): Promise<boolean> => {
      const p = pair.current;
      if (!p) return false;
      const dataKey = await unwrapDataKey({ wrapped: c.wrapped, privateKey: p.privateKey, publicKey: p.publicKey, userId, keyVersion: c.keyVersion });
      if (!dataKey) return false;
      await db.current?.put(STORE, c, CACHE);
      set({ kind: "ready", dataKey, keyVersion: c.keyVersion, deviceId: c.deviceId, proof: await keyProof(dataKey, userId, c.keyVersion) });
      return true;
    },
    [userId, set],
  );

  /** Acts on what the server says about this device. `quiet`: a re-check (don't show "loading" or errors over a ready state). */
  const apply = useCallback(
    async (first: ThisDeviceState, quiet: boolean): Promise<void> => {
      const p = pair.current;
      if (!p) return;
      let state = first;
      // At most twice: if another device (or tab) registered first, the server's new answer is used once.
      for (let attempt = 0; attempt < 2; attempt++) switch (state.kind) {
        case "first": {
          const dataKey = await newDataKey();
          const wrapped = await wrapDataKey({ dataKey, recipient: p.publicKey, userId, keyVersion: 1 });
          const proof = await keyProof(dataKey, userId, 1);
          const r = await registerFirstDevice({ publicKey: p.publicKey, name: deviceName(nameMaxLength), wrapped, proof });
          if (r.ok) {
            await db.current?.put(STORE, { deviceId: r.data.deviceId, keyVersion: 1, wrapped } satisfies Cached, CACHE);
            set({ kind: "ready", dataKey, keyVersion: 1, deviceId: r.data.deviceId, proof });
            return;
          }
          // Another device (or tab) registered first: ask again, once.
          const again = await getThisDevice(p.publicKey);
          if (attempt === 0 && again.ok && again.data.kind !== "first") {
            state = again.data;
            continue;
          }
          if (!quiet) set({ kind: "error", message: r.error });
          return;
        }
        case "known": {
          const cur = current.current;
          if (cur.kind === "ready" && cur.keyVersion === state.keyVersion && cur.deviceId === state.deviceId) return;
          if (await open({ deviceId: state.deviceId, keyVersion: state.keyVersion, wrapped: state.wrapped })) return;
          set({ kind: "error", message: SOMETHING_WRONG });
          return;
        }
        case "unknown": {
          // This device had my key before and the server doesn't know it now: its names go too.
          const hadKey = (await db.current?.get(STORE, CACHE)) !== undefined;
          await db.current?.delete(STORE, CACHE);
          if (hadKey) await wipePatientStore(patientsDbName, userId, wipeWaitMs);
          set({ kind: "needsApproval" });
          return;
        }
        case "removed":
          await leave();
          return;
      }
    },
    [userId, nameMaxLength, patientsDbName, wipeWaitMs, set, open, leave],
  );

  /** Asks the server about this device. Offline (or the server can't be reached): starts from the locked copy. */
  const check = useCallback(
    async (quiet: boolean) => {
      const p = pair.current;
      if (!p) return;
      let answer: Awaited<ReturnType<typeof getThisDevice>> | null = null;
      if (typeof navigator === "undefined" || navigator.onLine) {
        try {
          answer = await getThisDevice(p.publicKey);
        } catch {
          answer = null;
        }
      }
      if (answer?.ok) return apply(answer.data, quiet);
      if (current.current.kind === "ready") return; // keep what we have
      const cached = (await db.current?.get(STORE, CACHE)) as Cached | undefined;
      if (cached && (await open(cached))) return;
      if (!quiet) set({ kind: "error", message: answer && !answer.ok ? answer.error : NO_CONNECTION });
    },
    [apply, open, set],
  );

  // Start: open (or make) the key pair, then ask the server.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // A wipe left unfinished (the app closed, or another copy held the names): finish it first.
        if (wipeDue(patientsDbName, userId)) await wipePatientStore(patientsDbName, userId, wipeWaitMs);
        const d = await openKeyDb(keyDbName, userId);
        if (cancelled) return d.close();
        db.current = d;
        let p = (await d.get(STORE, PAIR)) as StoredPair | undefined;
        if (!p) {
          const made = await newDeviceKeyPair();
          const mine: StoredPair = { privateKey: made.privateKey, publicKey: await publicKeyText(made.publicKey) };
          try {
            await d.add(STORE, mine, PAIR); // refuses if another tab made one meanwhile: then use that one
            p = mine;
          } catch {
            p = (await d.get(STORE, PAIR)) as StoredPair;
          }
        }
        if (cancelled) return;
        pair.current = p;
        setPublicKey(p.publicKey);
        await check(false);
      } catch {
        if (!cancelled) set({ kind: "error", message: SOMETHING_WRONG }); // e.g. a private browsing window
      }
    })();
    return () => {
      cancelled = true;
      db.current?.close();
      db.current = null;
      pair.current = null;
    };
  }, [keyDbName, patientsDbName, wipeWaitMs, userId, check, set]);

  // Re-check when the app comes back to the front, and regularly: notices removal and a key changed elsewhere.
  useEffect(() => {
    const again = () => document.visibilityState === "visible" && current.current.kind !== "loading" && current.current.kind !== "removed" && check(true);
    document.addEventListener("visibilitychange", again);
    const timer = setInterval(again, recheckSec * 1000);
    return () => {
      document.removeEventListener("visibilitychange", again);
      clearInterval(timer);
    };
  }, [check, recheckSec]);

  const recheck = useCallback(() => {
    if (current.current.kind !== "removed") check(true);
  }, [check]);

  const startApproval = useCallback(async () => {
    const p = pair.current;
    if (!p) return { ok: false as const, error: SOMETHING_WRONG };
    const r = await requestDeviceApproval({ publicKey: p.publicKey, name: deviceName(nameMaxLength) });
    if (!r.ok) return r;
    return {
      ok: true as const,
      requestId: r.data.requestId,
      expiresAt: r.data.expiresAt,
      qr: qrText(r.data.requestId, p.publicKey),
      code: await shortCode(p.publicKey, format),
    };
  }, [nameMaxLength, format]);

  const checkApproved = useCallback(async () => {
    const p = pair.current;
    if (!p) return false;
    const r = await getThisDevice(p.publicKey);
    if (!r.ok || r.data.kind !== "known") return false;
    await apply(r.data, true);
    return current.current.kind === "ready";
  }, [apply]);

  const findRequest = useCallback(
    async (input: { code: string } | { qr: string }) => {
      let match: (r: DeviceRequest) => Promise<boolean>;
      if ("qr" in input) {
        const q = parseQrText(input.qr);
        if (!q) return { ok: false as const, error: NO_QR };
        match = async (r) => r.id === q.requestId && r.publicKey === q.publicKey;
      } else {
        const code = parseShortCode(input.code, format);
        if (!code) return { ok: false as const, error: NO_REQUEST };
        match = async (r) => (await shortCode(r.publicKey, format)) === code;
      }
      const list = await listDeviceRequests();
      if (!list.ok) return list;
      for (const r of list.data) if (await match(r)) return { ok: true as const, request: r };
      return { ok: false as const, error: NO_REQUEST };
    },
    [format],
  );

  const approve = useCallback(
    async (request: DeviceRequest) => {
      const cur = current.current;
      if (cur.kind !== "ready") return { ok: false as const, error: NOT_READY };
      const wrapped = await wrapDataKey({ dataKey: cur.dataKey, recipient: request.publicKey, userId, keyVersion: cur.keyVersion });
      const r = await approveDevice({ requestId: request.id, publicKey: request.publicKey, wrapped, keyVersion: cur.keyVersion, proof: cur.proof });
      if (!r.ok && r.error === KEY_CHANGED_ERROR) {
        await check(true); // the key changed on another device: take the new one, then try once more
        const now = current.current;
        if (now.kind !== "ready" || now.keyVersion === cur.keyVersion) return { ok: false as const, error: SOMETHING_WRONG };
        return approveDevice({
          requestId: request.id,
          publicKey: request.publicKey,
          wrapped: await wrapDataKey({ dataKey: now.dataKey, recipient: request.publicKey, userId, keyVersion: now.keyVersion }),
          keyVersion: now.keyVersion,
          proof: now.proof,
        }).then((x) => (x.ok ? { ok: true as const } : { ok: false as const, error: x.error === KEY_CHANGED_ERROR ? SOMETHING_WRONG : x.error }));
      }
      return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
    },
    [userId, check],
  );

  const removeDevice = useCallback(
    async (deviceId: string) => {
      // The server refuses (KEY_CHANGED_ERROR) if the key, my devices or my patients changed meanwhile:
      // then fetch everything again and redo it, once.
      for (let attempt = 0; ; attempt++) {
        const cur = current.current;
        if (cur.kind !== "ready") return { ok: false as const, error: NOT_READY };
        if (deviceId === cur.deviceId) return { ok: false as const, error: SOMETHING_WRONG };
        const [devices, details] = await Promise.all([listMyDevices(), listPatientDetails()]);
        if (!devices.ok) return devices;
        if (!details.ok) return details;
        const newKeyVersion = cur.keyVersion + 1;
        const dataKey = await newDataKey();
        // Every name, unlocked with the old key and locked again with the new one. One that won't open stops it all.
        const relocked: { patientId: string; locked: string }[] = [];
        for (const row of details.data) {
          const d = await unlockDetails(cur.dataKey, row.patientId, row.locked);
          if (!d) return { ok: false as const, error: UNREADABLE_NAMES };
          relocked.push({ patientId: row.patientId, locked: await lockDetails(dataKey, row.patientId, d) });
        }
        const remaining = devices.data.filter((d) => d.id !== deviceId);
        const wrapped = await Promise.all(
          remaining.map(async (d) => ({ deviceId: d.id, wrapped: await wrapDataKey({ dataKey, recipient: d.publicKey, userId, keyVersion: newKeyVersion }) })),
        );
        const newProof = await keyProof(dataKey, userId, newKeyVersion);
        const r = await removeDeviceAndRotate({ deviceId, newKeyVersion, wrapped, details: relocked, proof: cur.proof, newProof });
        if (!r.ok && r.error === KEY_CHANGED_ERROR) {
          if (attempt > 0) return { ok: false as const, error: SOMETHING_WRONG };
          await check(true); // maybe a new key from another device
          continue;
        }
        if (!r.ok) return { ok: false as const, error: r.error };
        const mine = wrapped.find((w) => w.deviceId === cur.deviceId);
        if (mine) await db.current?.put(STORE, { deviceId: cur.deviceId, keyVersion: newKeyVersion, wrapped: mine.wrapped } satisfies Cached, CACHE);
        set({ kind: "ready", dataKey, keyVersion: newKeyVersion, deviceId: cur.deviceId, proof: newProof });
        return { ok: true as const };
      }
    },
    [userId, check, set],
  );

  // STAND-IN (step 3): the lead fills these in.
  const [notice, setNotice] = useState<DeviceNotice | null>(null);
  const dismissNotice = useCallback(() => setNotice(null), []);
  const startOver = useCallback(async () => ({ ok: false as const, error: "Not built yet." }), []);

  const value = useMemo<DeviceKey>(
    () => ({ status, notice, dismissNotice, startOver, publicKey, startApproval, checkApproved, approve, findRequest, removeDevice, recheck }),
    [status, notice, dismissNotice, startOver, publicKey, startApproval, checkApproved, approve, findRequest, removeDevice, recheck],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDeviceKey(): DeviceKey {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDeviceKey outside DeviceKeyProvider");
  return v;
}
