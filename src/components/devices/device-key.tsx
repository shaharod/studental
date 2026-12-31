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
 * A PHONE BROWSER (not the installed app) never becomes a device (user, 2026-12-31): nothing is made, asked or
 * wiped here, and screens show codes only. On Android the installed app and Chrome share one storage: the key and
 * names in it are the app's, so the browser must leave them alone.
 *
 * The data key is only ever in memory here. The private key can't be exported, even by this code.
 * The approving device never trusts a public key from the server unless it matches the QR code or the typed code.
 *
 * SEALS (step 3; a break-in to only the database can't add a fake device or hand this device a fake key):
 *   - This device keeps its own random secret S (IndexedDB). Its row on the server keeps S boxed with the data key
 *     and a TAG = HMAC(S, wrapped key). A new wrapped key is used only if its tag checks with S.
 *   - A new device is approved with the one-time secret in its QR code / typed code, then swaps it for its own S.
 *   - A ready device opens every row's box: a row whose box doesn't open was not added by my devices, so it is
 *     removed (with a key change) and `notice` says so.
 *   - A secret is saved on this device BEFORE the call that registers it (candidates), so a lost answer can't lock
 *     the device out. Changes of this device's keys run one tab at a time (navigator.locks).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { openDB, type IDBPDatabase } from "idb";
import type { DeviceClientSettings } from "@/lib/calendar/types";
import { KEY_CHANGED_ERROR, type DeviceRequest, type PublicKeyText, type ThisDeviceState, type WrappedKey } from "@/lib/devices/types";
import {
  boxSecret,
  checkCodeSeal,
  checkWrapTag,
  codeSeal,
  newDataKey,
  newDeviceSecret,
  newShortCode,
  keyProof,
  newDeviceKeyPair,
  openSecretBox,
  stretchCode,
  parseQrText,
  parseShortCode,
  publicKeyText,
  qrText,
  unwrapDataKey,
  wrapDataKey,
  wrapTag,
  type CodeFormat,
} from "@/lib/devices/device-crypto";
import { describeDevice } from "@/lib/email/new-login";
import { lockDetails, unlockDetails } from "@/lib/patients/sync-crypto";
import { wipeDue, wipeAllPatientStores, wipePatientStore } from "@/lib/patients/local-store";
import { clearOutboxOnLogout } from "@/lib/offline/outbox-logout";
import { wipeOfflineData } from "@/lib/offline/wipe";
import { turnOffOnLogout } from "@/lib/push/client";
import { signOut } from "@/server/auth/actions";
import {
  approveDevice,
  finishDeviceSetup,
  getThisDevice,
  listDeviceKeys,
  listDeviceRequests,
  registerFirstDevice,
  removeDeviceAndRotate,
  requestDeviceApproval,
  startOverDevice,
} from "@/server/devices/actions";
import { listPatientDetails } from "@/server/patients/sync-actions";
import { useT } from "@/lib/i18n/client";
import { usePhoneBrowser } from "@/components/pwa/install-state";

export type DeviceKeyStatus =
  | { kind: "loading" }
  | { kind: "phoneBrowser" } // a phone browser: codes only, never a device
  // proof: shows the server this device holds the data key (sent with every change of keys or names)
  | { kind: "ready"; dataKey: CryptoKey; keyVersion: number; deviceId: string; proof: string }
  | { kind: "needsApproval" } // show "Add This Device" (names show as codes until then)
  | { kind: "removed" } // removed from another device: local names wiped, logging out
  // canReset: this device's stored key can't be used (failed check): "Set Up This Device Again" may be offered.
  // Not set for connection or server errors (the key is fine there; resetting would lose it).
  | { kind: "error"; message: string; canReset?: true };

/** Something the screens show once (then dismissNotice). */
export type DeviceNotice =
  | { kind: "unknownRemoved"; count: number } // "An unknown device was found and removed."
  | { kind: "unknownNotRemoved"; count: number }; // found, but removing it failed (tried again later)

export type DeviceKey = {
  status: DeviceKeyStatus;
  /** A phone browser: patient codes only. null = not known yet (don't open the names until it's false). */
  phoneBrowser: boolean | null;
  /** config patients.namesOn: off = codes only, on every device. */
  namesOn: boolean;
  /** For the install steps shown there. */
  app: { name: string; backupFileOn: boolean };
  /** e.g. an unknown device was found on my list (no valid seal) and removed. */
  notice: DeviceNotice | null;
  dismissNotice(): void;
  /** Lost every device: this device (needs approval) becomes my only device with a new data key. Names saved before are deleted. */
  startOver(code?: string): Promise<{ ok: true } | { ok: false; error: string }>;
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
  /** A device whose key check failed (status error): forget this device's keys and set it up again (approval or Start Over). */
  resetThisDevice(): Promise<void>;
};

/** What the provider needs from the central config (sent by the layout). */
export type DeviceKeySettings = {
  devices: DeviceClientSettings;
  /** config devices.localDbName: where this device's key pair is kept (user id appended). */
  keyDbName: string;
  /** config patients.namesOn: off = the names on this device are deleted. */
  namesOn: boolean;
  /** config patients.localDbName: the names on this device (wiped when this device is removed). */
  patientsDbName: string;
  /** config patients.wipeWaitMs: how long a wipe waits for other open copies to let go. */
  wipeWaitMs: number;
  /** Ask the server about this device this often (seconds) while the app is in front: notices removal / key change. */
  recheckSec: number;
  /** config pwa.installedUaMark: test browsers that count as the installed app. */
  installedUaMark: string;
  /** config pwa.shortName and patients.backupFileOn, for the install steps. */
  appName: string;
  backupFileOn: boolean;
};


const PAIR = "pair"; // { privateKey: CryptoKey (not extractable), publicKey: PublicKeyText }
const CACHE = "cache"; // { deviceId, keyVersion, wrapped }: the LOCKED data key, for offline starts
const SECRET = "secret"; // this device's own secret S (seals): checks every new wrapped key
const PENDING = "pending"; // Pending: the one-time secrets of my open "Add This Device" request
const CANDIDATES = "candidates"; // string[]: secrets saved before the call that registers one (first device, Start Over, finishing setup)
const STORE = "keys";

type StoredPair = { privateKey: CryptoKey; publicKey: PublicKeyText };
type Cached = { deviceId: string; keyVersion: number; wrapped: WrappedKey };
/** secret: the QR code's; codeKey: the typed code, stretched; expiresAtMs: this device's clock (refused after). */
type Pending = { requestId: string; secret: string; codeKey: string; expiresAtMs: number };
type Known = Extract<ThisDeviceState, { kind: "known" }>;

/** The call's answer, or null if it took longer than `ms` (then its result is unknown: check again, don't resend). */
async function timed<T>(call: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([call, new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

/** The seals of one device's wrapped key: its secret boxed with the data key + the wrapped key's tag. */
async function sealsFor(o: { dataKey: CryptoKey; secret: string; userId: string; publicKey: PublicKeyText; keyVersion: number; wrapped: WrappedKey }) {
  return { box: await boxSecret(o), tag: await wrapTag(o) };
}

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

const PHONE_BROWSER: DeviceKeyStatus = { kind: "phoneBrowser" };

const Ctx = createContext<DeviceKey | null>(null);

export function DeviceKeyProvider({ userId, settings, children }: { userId: string; settings: DeviceKeySettings; children: ReactNode }) {
  // Plain values only: the layout sends a NEW settings object on every server refresh.
  const { keyDbName, patientsDbName, recheckSec, wipeWaitMs, appName, backupFileOn, namesOn } = settings;
  const phoneBrowser = usePhoneBrowser(settings.installedUaMark);
  const { codeChars, codeGroup, codeAlphabet, nameMaxLength, secretBytes, codeIterations, requestMin, pendingSlackSec, checkTimeoutMs, candidatesKept } =
    settings.devices;
  const format: CodeFormat = useMemo(() => ({ codeChars, codeGroup, codeAlphabet }), [codeChars, codeGroup, codeAlphabet]);

  // Error texts in the user's language. A ref: the long jobs below read the current ones without
  // being remade when the language changes.
  const t = useT();
  const E = useRef(t.devices.errors);
  useEffect(() => {
    E.current = t.devices.errors;
  }, [t]);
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
  const [notice, setNotice] = useState<DeviceNotice | null>(null);
  /** "<deviceId>:<keyVersion>" whose device seals were checked this session. */
  const verified = useRef<string | null>(null);
  /** The account's key version, as an unknown device learns it (Start Over makes the next one). */
  const unknownVersion = useRef<number | null>(null);
  /** The one-time secret of the request findRequest() found (from the QR code or the typed code), for approve(). */
  const approvalSecret = useRef<{ requestId: string; secret: string } | null>(null);
  /** check(), for the jobs defined before it (rotate, verify). */
  const checkRef = useRef<(quiet: boolean) => Promise<void>>(async () => {});
  /** withLock, for rotate (defined before it). */
  const withLockRef = useRef(<T,>(job: () => Promise<T>): Promise<T> => job());
  /** "<deviceId>:<keyVersion>" whose unknown devices couldn't be removed: not tried again until the next start. */
  const verifyFailed = useRef<string | null>(null);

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

  /** Opens a locked data key with this device's private key (null if it doesn't open). */
  const unwrap = useCallback(
    async (c: { wrapped: WrappedKey; keyVersion: number }): Promise<CryptoKey | null> => {
      const p = pair.current;
      if (!p) return null;
      return unwrapDataKey({ wrapped: c.wrapped, privateKey: p.privateKey, publicKey: p.publicKey, userId, keyVersion: c.keyVersion });
    },
    [userId],
  );

  /** Becomes "ready" with this data key (and keeps the locked copy for offline starts). */
  const become = useCallback(
    async (c: Cached, dataKey: CryptoKey) => {
      await db.current?.put(STORE, c, CACHE);
      const before = current.current;
      if (before.kind === "ready" && before.keyVersion !== c.keyVersion) setNotice((n) => (n?.kind === "unknownNotRemoved" ? null : n)); // the key moved on: checked again
      set({ kind: "ready", dataKey, keyVersion: c.keyVersion, deviceId: c.deviceId, proof: await keyProof(dataKey, userId, c.keyVersion) });
    },
    [userId, set],
  );

  /** Opens the locked copy kept on this device (it was checked when it arrived): offline starts. */
  const open = useCallback(
    async (c: Cached): Promise<boolean> => {
      const dataKey = await unwrap(c);
      if (!dataKey) return false;
      await become(c, dataKey);
      return true;
    },
    [unwrap, become],
  );

  /**
   * May this wrapped key from the server be used? Its tag must check with this device's secret (or, right after
   * approval, with the one-time secret of my request). Devices from before step 3 have no secret yet: trusted once.
   */
  const accept = useCallback(
    async (s: Known): Promise<CryptoKey | "noOpen" | "sealFailed"> => {
      const p = pair.current;
      const d = db.current;
      if (!p || !d) return "noOpen";
      const dataKey = await unwrap(s);
      if (!dataKey) return "noOpen";
      const cached = (await d.get(STORE, CACHE)) as Cached | undefined;
      // An older key put back (by someone who kept one): refused.
      if (cached && cached.deviceId === s.deviceId && s.keyVersion < cached.keyVersion) return "sealFailed";
      // The same locked copy this device already accepted (and checked) before.
      if (cached && cached.deviceId === s.deviceId && cached.keyVersion === s.keyVersion && cached.wrapped === s.wrapped) return dataKey;
      const tagOk = (secret: string) => checkWrapTag({ secret, userId, publicKey: p.publicKey, keyVersion: s.keyVersion, wrapped: s.wrapped, tag: s.tag });
      const mine = (await d.get(STORE, SECRET)) as string | undefined;
      if (mine && (await tagOk(mine))) {
        await d.delete(STORE, CANDIDATES); // a new key tagged for my secret: the server holds this one
        return dataKey;
      }
      // A secret saved before a call whose answer never arrived (first device, Start Over, finishing setup).
      for (const c of ((await d.get(STORE, CANDIDATES)) as string[] | undefined) ?? []) {
        if (await tagOk(c)) {
          await d.put(STORE, c, SECRET);
          await d.delete(STORE, CANDIDATES);
          return dataKey;
        }
      }
      if (mine) return "sealFailed";
      const pending = (await d.get(STORE, PENDING)) as Pending | undefined;
      if (!pending) return "sealFailed";
      if (Date.now() > pending.expiresAtMs) {
        await d.delete(STORE, PENDING);
        return "sealFailed";
      }
      return (await tagOk(pending.secret)) || (await tagOk(pending.codeKey)) ? dataKey : "sealFailed";
    },
    [userId, unwrap],
  );

  /** Saves a secret on this device before the call that registers it (see accept()). */
  const addCandidate = useCallback(async (secret: string) => {
    const d = db.current;
    // Closed (the screen moved on): don't send the call at all, or the secret it registers would be lost.
    if (!d) throw new Error("device-key: key store closed");
    const list = ((await d.get(STORE, CANDIDATES)) as string[] | undefined) ?? [];
    await d.put(STORE, [...list, secret].slice(-candidatesKept), CANDIDATES);
  }, [candidatesKept]);

  /** The call went through: this secret is this device's. The other candidates stay (a call from another tab that
   *  timed out may still land later); they're cleared once a NEW key arrives tagged for this secret (accept()). */
  const keepSecret = useCallback(async (secret: string) => {
    await db.current?.put(STORE, secret, SECRET);
  }, []);

  /** Just approved: swap the one-time secret for this device's own (so the typed code is worthless after this). */
  const finishSetup = useCallback(
    async (s: Known, dataKey: CryptoKey, proof: string) => {
      const p = pair.current;
      if (!p || !db.current) return;
      try {
        const secret = newDeviceSecret(secretBytes);
        const seals = await sealsFor({ dataKey, secret, userId, publicKey: p.publicKey, keyVersion: s.keyVersion, wrapped: s.wrapped });
        await addCandidate(secret);
        const r = await timed(finishDeviceSetup({ publicKey: p.publicKey, keyVersion: s.keyVersion, proof, ...seals }), checkTimeoutMs);
        if (!r?.ok) return; // offline, too slow or the key moved on: tried again at the next start (the candidate covers a late success)
        await keepSecret(secret);
        await db.current?.delete(STORE, PENDING);
      } catch {
        // no connection: tried again at the next start
      }
    },
    [userId, secretBytes, checkTimeoutMs, addCandidate, keepSecret],
  );

  /**
   * Remove devices and change the data key: every name re-locked, the new key wrapped + sealed for each remaining
   * device. `remove` = the device I chose (null: only unknown ones); rows whose seal doesn't open are unknown and go too.
   * The server refuses (KEY_CHANGED_ERROR) if the key, my devices or my patients changed meanwhile: then redo it, once.
   */
  const rotate = useCallback(
    async (o: { remove: string | null; unknown: string[] }): Promise<{ ok: true } | { ok: false; error: string }> => {
      for (let attempt = 0; ; attempt++) {
        const cur = current.current;
        if (cur.kind !== "ready") return { ok: false, error: E.current.notReady };
        if (o.remove === cur.deviceId) return { ok: false, error: E.current.somethingWrong };
        const mySecret = (await db.current?.get(STORE, SECRET)) as string | undefined;
        if (!mySecret) return { ok: false, error: E.current.somethingWrong }; // setup not finished yet (finishSetup at the next start)
        const [rows, details] = await Promise.all([listDeviceKeys(), listPatientDetails()]);
        if (!rows.ok) return rows;
        if (!details.ok) return details;
        const newKeyVersion = cur.keyVersion + 1;
        const dataKey = await newDataKey();
        const relocked: { patientId: string; locked: string }[] = [];
        for (const row of details.data) {
          const d = await unlockDetails(cur.dataKey, row.patientId, row.locked);
          if (!d) return { ok: false, error: E.current.unreadableNames };
          relocked.push({ patientId: row.patientId, locked: await lockDetails(dataKey, row.patientId, d) });
        }
        const gone = new Set<string>([...(o.remove ? [o.remove] : []), ...o.unknown]);
        const unknown = o.unknown.filter((id) => rows.data.some((r) => r.id === id));
        const wrapped: { deviceId: string; wrapped: WrappedKey; box: string; tag: string }[] = [];
        for (const r of rows.data) {
          if (gone.has(r.id)) continue;
          const secret =
            r.id === cur.deviceId
              ? mySecret
              : r.keyVersion === cur.keyVersion
                ? await openSecretBox({ dataKey: cur.dataKey, box: r.secretBox, userId, publicKey: r.publicKey, keyVersion: r.keyVersion })
                : null;
          if (!secret) {
            unknown.push(r.id); // not added by my devices: it doesn't get the new key
            continue;
          }
          const w = await wrapDataKey({ dataKey, recipient: r.publicKey, userId, keyVersion: newKeyVersion });
          wrapped.push({ deviceId: r.id, wrapped: w, ...(await sealsFor({ dataKey, secret, userId, publicKey: r.publicKey, keyVersion: newKeyVersion, wrapped: w })) });
        }
        if (o.remove && !rows.data.some((r) => r.id === o.remove)) return { ok: false, error: E.current.notOnList };
        if (!o.remove && unknown.length === 0) return { ok: true };
        const newProof = await keyProof(dataKey, userId, newKeyVersion);
        // The change and this device's new state, under the lock (no older server answer is applied after it).
        const r = await withLockRef.current(async () => {
          const still = current.current;
          if (still.kind !== "ready" || still.keyVersion !== cur.keyVersion || still.deviceId !== cur.deviceId) {
            return { ok: false as const, error: KEY_CHANGED_ERROR };
          }
          const res = await timed(
            removeDeviceAndRotate({ deviceId: o.remove, unknown, newKeyVersion, wrapped, details: relocked, proof: cur.proof, newProof }),
            checkTimeoutMs,
          );
          if (!res) return { ok: false as const, error: E.current.tooSlow }; // unknown: the next check takes the new key if it went through
          if (!res.ok) return res;
          const mine = wrapped.find((w) => w.deviceId === cur.deviceId);
          if (mine) await db.current?.put(STORE, { deviceId: cur.deviceId, keyVersion: newKeyVersion, wrapped: mine.wrapped } satisfies Cached, CACHE);
          verified.current = `${cur.deviceId}:${newKeyVersion}`;
          set({ kind: "ready", dataKey, keyVersion: newKeyVersion, deviceId: cur.deviceId, proof: newProof });
          setNotice((n) => (n?.kind === "unknownNotRemoved" ? null : n));
          return res;
        });
        if (!r.ok && r.error === KEY_CHANGED_ERROR) {
          if (attempt > 0) return { ok: false, error: E.current.somethingWrong };
          await checkRef.current(true); // maybe a new key from another device (the lock is free again here)
          continue;
        }
        if (!r.ok) return { ok: false, error: r.error };
        if (unknown.length > 0) setNotice({ kind: "unknownRemoved", count: unknown.length }); // after the change (screens reload then)
        return { ok: true };
      }
    },
    [userId, checkTimeoutMs, set],
  );

  /** A ready device checks every device's seal (once per key version); unknown ones are removed with a key change. */
  const verify = useCallback(async () => {
    try {
      const cur = current.current;
      if (cur.kind !== "ready") return;
      const id = `${cur.deviceId}:${cur.keyVersion}`;
      if (verified.current === id || verifyFailed.current === id) return;
      if (!(await db.current?.get(STORE, SECRET))) return; // setup not finished yet
      const rows = await listDeviceKeys();
      if (!rows.ok) return;
      const now = current.current;
      if (now.kind !== "ready" || `${now.deviceId}:${now.keyVersion}` !== id) return;
      if (rows.data.some((r) => r.keyVersion > cur.keyVersion)) return void checkRef.current(true); // I'm behind: take the new key first
      const unknown: string[] = [];
      for (const r of rows.data) {
        if (r.id === cur.deviceId) continue;
        const ok =
          r.keyVersion === cur.keyVersion &&
          (await openSecretBox({ dataKey: cur.dataKey, box: r.secretBox, userId, publicKey: r.publicKey, keyVersion: r.keyVersion })) !== null;
        if (!ok) unknown.push(r.id);
      }
      if (unknown.length === 0) {
        verified.current = id;
        return;
      }
      const r = await rotate({ remove: null, unknown });
      if (!r.ok) {
        verifyFailed.current = id; // not again on every re-check: at the next start
        setNotice({ kind: "unknownNotRemoved", count: unknown.length });
      }
    } catch {
      // no connection: checked again at the next start
    }
  }, [userId, rotate]);

  /** One tab at a time changes this device's keys (they share the key pair and its secret). */
  const withLock = useCallback(
    <T,>(job: () => Promise<T>): Promise<T> =>
      typeof navigator !== "undefined" && navigator.locks ? (navigator.locks.request(`${keyDbName}-${userId}`, job) as Promise<T>) : job(),
    [keyDbName, userId],
  );

  /** getThisDevice, but given up after devices.checkTimeoutMs (a hung request must not hold the lock). null = no answer. */
  const askServer = useCallback(
    async (key: PublicKeyText) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          getThisDevice(key),
          new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), checkTimeoutMs);
          }),
        ]);
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },
    [checkTimeoutMs],
  );

  /** Acts on what the server says about this device. `quiet`: a re-check (don't show "loading" or errors over a ready state). */
  const apply = useCallback(
    // Callers hold the lock (withLock) and fetched `first` inside it, so no older answer is acted on later.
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
          const secret = newDeviceSecret(secretBytes);
          const seals = await sealsFor({ dataKey, secret, userId, publicKey: p.publicKey, keyVersion: 1, wrapped });
          await addCandidate(secret);
          const r = await timed(registerFirstDevice({ publicKey: p.publicKey, name: deviceName(nameMaxLength), wrapped, proof, ...seals }), checkTimeoutMs);
          if (!r) {
            if (!quiet) set({ kind: "error", message: E.current.noConnection }); // unknown: the next check finds it (candidate)
            return;
          }
          if (r.ok) {
            await keepSecret(secret);
            await db.current?.delete(STORE, PENDING);
            await db.current?.put(STORE, { deviceId: r.data.deviceId, keyVersion: 1, wrapped } satisfies Cached, CACHE);
            verified.current = `${r.data.deviceId}:1`;
            set({ kind: "ready", dataKey, keyVersion: 1, deviceId: r.data.deviceId, proof });
            return;
          }
          // Another device (or tab) registered first: ask again, once.
          const again = await askServer(p.publicKey);
          if (attempt === 0 && again?.ok && again.data.kind !== "first") {
            state = again.data;
            continue;
          }
          if (!quiet) set({ kind: "error", message: r.error });
          return;
        }
        case "known": {
          const cur = current.current;
          // Nothing new (and this device has its secret; without it, go on: it picks it up or seals the old devices).
          if (cur.kind === "ready" && cur.keyVersion === state.keyVersion && cur.deviceId === state.deviceId && (await db.current?.get(STORE, SECRET))) {
            void verify();
            return;
          }
          const got = await accept(state);
          if (got === "noOpen") return set({ kind: "error", message: E.current.keyWontOpen, canReset: true });
          if (got === "sealFailed") return set({ kind: "error", message: E.current.sealFailed, canReset: true });
          await become({ deviceId: state.deviceId, keyVersion: state.keyVersion, wrapped: state.wrapped }, got);
          const now = current.current;
          if (now.kind !== "ready") return;
          if (!(await db.current?.get(STORE, SECRET))) await finishSetup(state, got, now.proof);
          void verify();
          return;
        }
        case "unknown": {
          unknownVersion.current = state.keyVersion;
          // This device had my key before and the server doesn't know it now: its names go too.
          const hadKey = (await db.current?.get(STORE, CACHE)) !== undefined;
          await db.current?.delete(STORE, CACHE);
          await db.current?.delete(STORE, SECRET);
          await db.current?.delete(STORE, CANDIDATES);
          if (hadKey) await wipePatientStore(patientsDbName, userId, wipeWaitMs);
          set({ kind: "needsApproval" });
          return;
        }
        case "removed":
          await leave();
          return;
      }
    },
    [userId, nameMaxLength, secretBytes, checkTimeoutMs, patientsDbName, wipeWaitMs, set, accept, become, finishSetup, addCandidate, keepSecret, verify, leave, askServer],
  );

  /** Asks the server about this device. Offline (or the server can't be reached): starts from the locked copy. */
  const check = useCallback(
    (quiet: boolean) => withLock(async () => {
      const p = pair.current;
      if (!p) return;
      let answer: Awaited<ReturnType<typeof getThisDevice>> | null = null;
      if (typeof navigator === "undefined" || navigator.onLine) answer = await askServer(p.publicKey);
      if (answer?.ok) {
        try {
          return await apply(answer.data, quiet);
        } catch {
          if (current.current.kind === "ready") return; // e.g. the connection dropped mid-way: keep what we have
          if (!quiet) set({ kind: "error", message: E.current.noConnection });
          return;
        }
      }
      if (current.current.kind === "ready") return; // keep what we have
      const cached = (await db.current?.get(STORE, CACHE)) as Cached | undefined;
      if (cached && (await open(cached))) return;
      if (!quiet) set({ kind: "error", message: answer && !answer.ok ? answer.error : E.current.noConnection });
    }),
    [apply, open, set, withLock, askServer],
  );
  useEffect(() => {
    checkRef.current = check;
    withLockRef.current = withLock;
  }, [check, withLock]);

  // Names are off (config patients.namesOn): delete the ones this device has, in a phone's browser too.
  // If another open copy of the app holds them, the next start tries again.
  useEffect(() => {
    if (!namesOn) void wipePatientStore(patientsDbName, userId, wipeWaitMs).then(() => wipeAllPatientStores(patientsDbName));
  }, [namesOn, patientsDbName, userId, wipeWaitMs]);

  // Start: open (or make) the key pair, then ask the server. Never in a phone browser.
  useEffect(() => {
    if (phoneBrowser !== false) return;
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
        if (!cancelled) set({ kind: "error", message: E.current.somethingWrong }); // e.g. a private browsing window
      }
    })();
    return () => {
      cancelled = true;
      db.current?.close();
      db.current = null;
      pair.current = null;
    };
  }, [keyDbName, patientsDbName, wipeWaitMs, userId, check, set, phoneBrowser]);

  // Re-check when the app comes back to the front, and regularly: notices removal and a key changed elsewhere.
  useEffect(() => {
    if (phoneBrowser !== false) return;
    const again = () => document.visibilityState === "visible" && current.current.kind !== "loading" && current.current.kind !== "removed" && check(true);
    document.addEventListener("visibilitychange", again);
    const timer = setInterval(again, recheckSec * 1000);
    return () => {
      document.removeEventListener("visibilitychange", again);
      clearInterval(timer);
    };
  }, [check, recheckSec, phoneBrowser]);

  const recheck = useCallback(() => {
    if (current.current.kind !== "removed") check(true);
  }, [check]);

  const startApproval = useCallback(async () => {
    const p = pair.current;
    if (!p || !db.current) return { ok: false as const, error: E.current.somethingWrong };
    // One-time secrets: a long one in the QR code, a short one to type (stretched). The server sees neither.
    const secret = newDeviceSecret(secretBytes);
    const code = newShortCode(format);
    const codeKey = await stretchCode({ code, userId, publicKey: p.publicKey, iterations: codeIterations });
    const r = await requestDeviceApproval({ publicKey: p.publicKey, name: deviceName(nameMaxLength), codeSeal: await codeSeal(codeKey, p.publicKey) });
    if (!r.ok) return r;
    const expiresAtMs = Date.now() + (requestMin * 60 + pendingSlackSec) * 1000;
    await db.current.put(STORE, { requestId: r.data.requestId, secret, codeKey, expiresAtMs } satisfies Pending, PENDING);
    return { ok: true as const, requestId: r.data.requestId, expiresAt: r.data.expiresAt, qr: qrText(r.data.requestId, p.publicKey, secret), code };
  }, [userId, nameMaxLength, format, secretBytes, codeIterations, requestMin, pendingSlackSec]);

  const checkApproved = useCallback(
    () => withLock(async () => {
      const p = pair.current;
      if (!p) return false;
      const r = await askServer(p.publicKey);
      if (!r?.ok || r.data.kind !== "known") return false;
      try {
        await apply(r.data, true);
      } catch {
        return false; // tried again at the next check
      }
      return current.current.kind === "ready";
    }),
    [apply, withLock, askServer],
  );

  const findRequest = useCallback(
    async (input: { code: string } | { qr: string }) => {
      approvalSecret.current = null;
      let match: (r: DeviceRequest) => Promise<string | null>; // the secret that proves the request's key
      if ("qr" in input) {
        const q = parseQrText(input.qr);
        if (!q) return { ok: false as const, error: E.current.noQr };
        match = async (r) => (r.id === q.requestId && r.publicKey === q.publicKey ? q.secret : null);
      } else {
        const code = parseShortCode(input.code, format);
        if (!code) return { ok: false as const, error: E.current.noRequest };
        match = async (r) => {
          if (!r.codeSeal) return null;
          const codeKey = await stretchCode({ code, userId, publicKey: r.publicKey, iterations: codeIterations });
          return (await checkCodeSeal(codeKey, r.publicKey, r.codeSeal)) ? codeKey : null;
        };
      }
      const list = await listDeviceRequests();
      if (!list.ok) return list;
      const found: { request: DeviceRequest; secret: string }[] = [];
      for (const r of list.data) {
        const secret = await match(r);
        if (secret) found.push({ request: r, secret });
      }
      if (found.length > 1) return { ok: false as const, error: E.current.twoRequests }; // can't tell which is real: approve none
      if (found.length === 0) return { ok: false as const, error: E.current.noRequest };
      approvalSecret.current = { requestId: found[0].request.id, secret: found[0].secret };
      return { ok: true as const, request: found[0].request };
    },
    [userId, format, codeIterations],
  );

  const approve = useCallback(
    async (request: DeviceRequest) => {
      const found = approvalSecret.current;
      if (!found || found.requestId !== request.id) return { ok: false as const, error: E.current.noRequest };
      const send = async (now: Extract<DeviceKeyStatus, { kind: "ready" }>) => {
        const wrapped = await wrapDataKey({ dataKey: now.dataKey, recipient: request.publicKey, userId, keyVersion: now.keyVersion });
        const seals = await sealsFor({ dataKey: now.dataKey, secret: found.secret, userId, publicKey: request.publicKey, keyVersion: now.keyVersion, wrapped });
        return approveDevice({ requestId: request.id, publicKey: request.publicKey, wrapped, keyVersion: now.keyVersion, proof: now.proof, ...seals });
      };
      const cur = current.current;
      if (cur.kind !== "ready") return { ok: false as const, error: E.current.notReady };
      const r = await send(cur);
      if (!r.ok && r.error === KEY_CHANGED_ERROR) {
        await check(true); // the key changed on another device: take the new one, then try once more
        const now = current.current;
        if (now.kind !== "ready" || now.keyVersion === cur.keyVersion) return { ok: false as const, error: E.current.somethingWrong };
        const again = await send(now);
        return again.ok ? { ok: true as const } : { ok: false as const, error: again.error === KEY_CHANGED_ERROR ? E.current.somethingWrong : again.error };
      }
      if (r.ok) approvalSecret.current = null;
      return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
    },
    [userId, check],
  );

  const removeDevice = useCallback((deviceId: string) => rotate({ remove: deviceId, unknown: [] }), [rotate]);

  const dismissNotice = useCallback(() => setNotice(null), []);

  const startOver = useCallback((code?: string) => withLock(async () => {
    const p = pair.current;
    if (!p || !db.current) return { ok: false as const, error: E.current.somethingWrong };
    try {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (current.current.kind !== "needsApproval") return { ok: false as const, error: E.current.notNeeded };
      const version = unknownVersion.current;
      if (!version) return { ok: false as const, error: E.current.somethingWrong };
      const keyVersion = version + 1;
      const dataKey = await newDataKey();
      const wrapped = await wrapDataKey({ dataKey, recipient: p.publicKey, userId, keyVersion });
      const proof = await keyProof(dataKey, userId, keyVersion);
      const secret = newDeviceSecret(secretBytes);
      const seals = await sealsFor({ dataKey, secret, userId, publicKey: p.publicKey, keyVersion, wrapped });
      await addCandidate(secret);
      const r = await timed(
        startOverDevice({ publicKey: p.publicKey, name: deviceName(nameMaxLength), newKeyVersion: keyVersion, wrapped, proof, ...seals, code }),
        checkTimeoutMs,
      );
      if (!r) return { ok: false as const, error: E.current.tooSlow }; // unknown: the next check finds it (candidate)
      if (!r.ok && r.error === KEY_CHANGED_ERROR && attempt === 0) {
        const again = await askServer(p.publicKey); // the key changed meanwhile: learn the new version, once
        if (!again?.ok || again.data.kind !== "unknown") return { ok: false as const, error: E.current.somethingWrong };
        unknownVersion.current = again.data.keyVersion;
        continue;
      }
      if (!r.ok) return { ok: false as const, error: r.error === KEY_CHANGED_ERROR ? E.current.somethingWrong : r.error };
      await keepSecret(secret);
      await db.current?.delete(STORE, PENDING);
      await db.current?.put(STORE, { deviceId: r.data.deviceId, keyVersion, wrapped } satisfies Cached, CACHE);
      verified.current = `${r.data.deviceId}:${keyVersion}`;
      set({ kind: "ready", dataKey, keyVersion, deviceId: r.data.deviceId, proof });
      return { ok: true as const };
    }
    return { ok: false as const, error: E.current.somethingWrong };
    } catch {
      return { ok: false as const, error: E.current.noConnection }; // nothing sent, or its answer lost: the next check sorts it out
    }
  }), [userId, nameMaxLength, secretBytes, checkTimeoutMs, set, addCandidate, keepSecret, withLock, askServer]);

  const resetThisDevice = useCallback(async () => {
    db.current?.close();
    db.current = null;
    await deleteDb(`${keyDbName}-${userId}`);
    await wipePatientStore(patientsDbName, userId, wipeWaitMs); // its names go too (as the confirm window says)
    window.location.reload(); // a new key pair: then Add This Device or Start Over
  }, [keyDbName, patientsDbName, userId, wipeWaitMs]);

  const value = useMemo<DeviceKey>(
    () => ({ status: phoneBrowser ? PHONE_BROWSER : status, phoneBrowser, namesOn, app: { name: appName, backupFileOn }, notice, dismissNotice, startOver, resetThisDevice, publicKey, startApproval, checkApproved, approve, findRequest, removeDevice, recheck }),
    [status, phoneBrowser, namesOn, appName, backupFileOn, notice, dismissNotice, startOver, resetThisDevice, publicKey, startApproval, checkApproved, approve, findRequest, removeDevice, recheck],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDeviceKey(): DeviceKey {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDeviceKey outside DeviceKeyProvider");
  return v;
}
