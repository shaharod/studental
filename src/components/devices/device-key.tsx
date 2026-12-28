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
 *
 * SEALS (step 3; a break-in to only the database can't add a fake device or hand this device a fake key):
 *   - This device keeps its own random secret S (IndexedDB). Its row on the server keeps S boxed with the data key
 *     and a TAG = HMAC(S, wrapped key). A new wrapped key is used only if its tag checks with S.
 *   - A new device is approved with the one-time secret in its QR code / typed code, then swaps it for its own S.
 *   - A ready device opens every row's box: a row whose box doesn't open was not added by my devices, so it is
 *     removed (with a key change) and `notice` says so.
 *   - Devices from before step 3 (no seals yet): the first one per account to run this seals every row (trust on
 *     first use).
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
import { wipeDue, wipePatientStore } from "@/lib/patients/local-store";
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
  sealDevices,
  startOverDevice,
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
const SEAL_FAILED =
  "This device couldn't confirm that its key came from one of your devices, so patient names stay locked here. Remove this device from another device, then add it again.";
const NOT_NEEDED = "This device is already added.";

const PAIR = "pair"; // { privateKey: CryptoKey (not extractable), publicKey: PublicKeyText }
const CACHE = "cache"; // { deviceId, keyVersion, wrapped }: the LOCKED data key, for offline starts
const SECRET = "secret"; // this device's own secret S (seals): checks every new wrapped key
const PENDING = "pending"; // { requestId, secret, code }: the one-time secrets of my open "Add This Device" request
const STORE = "keys";

type StoredPair = { privateKey: CryptoKey; publicKey: PublicKeyText };
type Cached = { deviceId: string; keyVersion: number; wrapped: WrappedKey };
type Pending = { requestId: string; secret: string; code: string };
type Known = Extract<ThisDeviceState, { kind: "known" }>;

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

const Ctx = createContext<DeviceKey | null>(null);

export function DeviceKeyProvider({ userId, settings, children }: { userId: string; settings: DeviceKeySettings; children: ReactNode }) {
  // Plain values only: the layout sends a NEW settings object on every server refresh.
  const { keyDbName, patientsDbName, recheckSec, wipeWaitMs } = settings;
  const { codeChars, codeGroup, codeAlphabet, nameMaxLength, secretBytes } = settings.devices;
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
  const [notice, setNotice] = useState<DeviceNotice | null>(null);
  /** "<deviceId>:<keyVersion>" whose device seals were checked this session. */
  const verified = useRef<string | null>(null);
  /** The account's key version, as an unknown device learns it (Start Over makes the next one). */
  const unknownVersion = useRef<number | null>(null);
  /** The one-time secret of the request findRequest() found (from the QR code or the typed code), for approve(). */
  const approvalSecret = useRef<{ requestId: string; secret: string } | null>(null);
  /** check(), for the jobs defined before it (rotate, verify). */
  const checkRef = useRef<(quiet: boolean) => Promise<void>>(async () => {});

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
      // The same locked copy this device already accepted (and checked) before.
      const accepted = !!cached && cached.deviceId === s.deviceId && cached.keyVersion === s.keyVersion && cached.wrapped === s.wrapped;
      const tagOk = async (secret: string) =>
        accepted || (await checkWrapTag({ secret, userId, publicKey: p.publicKey, keyVersion: s.keyVersion, wrapped: s.wrapped, tag: s.tag }));
      const mine = (await d.get(STORE, SECRET)) as string | undefined;
      if (mine) return (await tagOk(mine)) ? dataKey : "sealFailed";
      const pending = (await d.get(STORE, PENDING)) as Pending | undefined;
      if (pending) return (await tagOk(pending.secret)) || (await tagOk(pending.code)) ? dataKey : "sealFailed";
      if (s.secretBox === null) return dataKey; // from before step 3: sealed right after (sealLegacy)
      // Sealed by another of my devices while this one was away: its secret is in its box (and must check the tag).
      const fromBox = await openSecretBox({ dataKey, box: s.secretBox, userId, publicKey: p.publicKey, keyVersion: s.keyVersion });
      if (fromBox && (await tagOk(fromBox))) {
        await d.put(STORE, fromBox, SECRET);
        return dataKey;
      }
      return accepted ? dataKey : "sealFailed";
    },
    [userId, unwrap],
  );

  /** Just approved: swap the one-time secret for this device's own (so a short typed code is worthless after this). */
  const finishSetup = useCallback(
    async (s: Known, dataKey: CryptoKey, proof: string) => {
      const p = pair.current;
      const d = db.current;
      if (!p || !d) return;
      const secret = newDeviceSecret(secretBytes);
      const seals = await sealsFor({ dataKey, secret, userId, publicKey: p.publicKey, keyVersion: s.keyVersion, wrapped: s.wrapped });
      const r = await finishDeviceSetup({ publicKey: p.publicKey, keyVersion: s.keyVersion, proof, ...seals });
      if (!r.ok) return; // offline or the key moved on: tried again at the next start (the request's secret still checks)
      await d.put(STORE, secret, SECRET);
      await d.delete(STORE, PENDING);
    },
    [userId, secretBytes],
  );

  /** First start of step 3 on an account from step 1: seal every device that has no seal yet, all at once. */
  const sealLegacy = useCallback(
    async (dataKey: CryptoKey, keyVersion: number, proof: string): Promise<boolean> => {
      const p = pair.current;
      const d = db.current;
      if (!p || !d) return false;
      const rows = await listDeviceKeys();
      if (!rows.ok) return false;
      let mine: string | null = null;
      const sealed: { deviceId: string; box: string; tag: string }[] = [];
      for (const r of rows.data) {
        if (r.secretBox !== null) continue;
        if (r.keyVersion !== keyVersion) return false; // the key moved on meanwhile: the next check sorts it out
        const secret = newDeviceSecret(secretBytes);
        if (r.publicKey === p.publicKey) mine = secret;
        sealed.push({ deviceId: r.id, ...(await sealsFor({ dataKey, secret, userId, publicKey: r.publicKey, keyVersion, wrapped: r.wrapped })) });
      }
      if (!mine) return false; // my own row is sealed already (another device did it): accept() takes it from the box
      const res = await sealDevices({ keyVersion, rows: sealed, proof });
      if (!res.ok) return false;
      // Only now: a device that has a secret treats rows without a seal as unknown.
      await d.put(STORE, mine, SECRET);
      return true;
    },
    [userId, secretBytes],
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
        if (cur.kind !== "ready") return { ok: false, error: NOT_READY };
        if (o.remove === cur.deviceId) return { ok: false, error: SOMETHING_WRONG };
        const mySecret = (await db.current?.get(STORE, SECRET)) as string | undefined;
        if (!mySecret) return { ok: false, error: SOMETHING_WRONG }; // not sealed yet (sealLegacy runs at start)
        const [rows, details] = await Promise.all([listDeviceKeys(), listPatientDetails()]);
        if (!rows.ok) return rows;
        if (!details.ok) return details;
        const newKeyVersion = cur.keyVersion + 1;
        const dataKey = await newDataKey();
        const relocked: { patientId: string; locked: string }[] = [];
        for (const row of details.data) {
          const d = await unlockDetails(cur.dataKey, row.patientId, row.locked);
          if (!d) return { ok: false, error: UNREADABLE_NAMES };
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
        if (o.remove && !rows.data.some((r) => r.id === o.remove)) return { ok: false, error: "That device isn't on your list any more." };
        if (!o.remove && unknown.length === 0) return { ok: true };
        const newProof = await keyProof(dataKey, userId, newKeyVersion);
        const r = await removeDeviceAndRotate({ deviceId: o.remove, unknown, newKeyVersion, wrapped, details: relocked, proof: cur.proof, newProof });
        if (!r.ok && r.error === KEY_CHANGED_ERROR) {
          if (attempt > 0) return { ok: false, error: SOMETHING_WRONG };
          await checkRef.current(true); // maybe a new key from another device
          continue;
        }
        if (!r.ok) return { ok: false, error: r.error };
        const mine = wrapped.find((w) => w.deviceId === cur.deviceId);
        if (mine) await db.current?.put(STORE, { deviceId: cur.deviceId, keyVersion: newKeyVersion, wrapped: mine.wrapped } satisfies Cached, CACHE);
        verified.current = `${cur.deviceId}:${newKeyVersion}`;
        set({ kind: "ready", dataKey, keyVersion: newKeyVersion, deviceId: cur.deviceId, proof: newProof });
        if (unknown.length > 0) setNotice({ kind: "unknownRemoved", count: unknown.length }); // after the change (screens reload then)
        return { ok: true };
      }
    },
    [userId, set],
  );

  /** A ready device checks every device's seal (once per key version); unknown ones are removed with a key change. */
  const verify = useCallback(async () => {
    const cur = current.current;
    if (cur.kind !== "ready") return;
    const id = `${cur.deviceId}:${cur.keyVersion}`;
    if (verified.current === id) return;
    if (!(await db.current?.get(STORE, SECRET))) return; // not sealed yet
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
    verified.current = id;
    if (unknown.length > 0) await rotate({ remove: null, unknown });
  }, [userId, rotate]);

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
          const secret = newDeviceSecret(secretBytes);
          const seals = await sealsFor({ dataKey, secret, userId, publicKey: p.publicKey, keyVersion: 1, wrapped });
          const r = await registerFirstDevice({ publicKey: p.publicKey, name: deviceName(nameMaxLength), wrapped, proof, ...seals });
          if (r.ok) {
            await db.current?.put(STORE, secret, SECRET);
            await db.current?.delete(STORE, PENDING);
            await db.current?.put(STORE, { deviceId: r.data.deviceId, keyVersion: 1, wrapped } satisfies Cached, CACHE);
            verified.current = `${r.data.deviceId}:1`;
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
          // Nothing new (and this device has its secret; without it, go on: it picks it up or seals the old devices).
          if (cur.kind === "ready" && cur.keyVersion === state.keyVersion && cur.deviceId === state.deviceId && (await db.current?.get(STORE, SECRET))) {
            void verify();
            return;
          }
          const got = await accept(state);
          if (got === "noOpen") return set({ kind: "error", message: SOMETHING_WRONG });
          if (got === "sealFailed") return set({ kind: "error", message: SEAL_FAILED });
          await become({ deviceId: state.deviceId, keyVersion: state.keyVersion, wrapped: state.wrapped }, got);
          const now = current.current;
          if (now.kind !== "ready") return;
          if (await db.current?.get(STORE, PENDING)) await finishSetup(state, got, now.proof);
          else if (!(await db.current?.get(STORE, SECRET)) && state.secretBox === null) await sealLegacy(got, state.keyVersion, now.proof);
          void verify();
          return;
        }
        case "unknown": {
          unknownVersion.current = state.keyVersion;
          // This device had my key before and the server doesn't know it now: its names go too.
          const hadKey = (await db.current?.get(STORE, CACHE)) !== undefined;
          await db.current?.delete(STORE, CACHE);
          await db.current?.delete(STORE, SECRET);
          if (hadKey) await wipePatientStore(patientsDbName, userId, wipeWaitMs);
          set({ kind: "needsApproval" });
          return;
        }
        case "removed":
          await leave();
          return;
      }
    },
    [userId, nameMaxLength, secretBytes, patientsDbName, wipeWaitMs, set, accept, become, finishSetup, sealLegacy, verify, leave],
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
  useEffect(() => {
    checkRef.current = check;
  }, [check]);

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
    if (!p || !db.current) return { ok: false as const, error: SOMETHING_WRONG };
    // One-time secrets: a long one in the QR code, a short one to type. The server sees neither.
    const secret = newDeviceSecret(secretBytes);
    const code = newShortCode(format);
    const r = await requestDeviceApproval({ publicKey: p.publicKey, name: deviceName(nameMaxLength), codeSeal: await codeSeal(code, p.publicKey) });
    if (!r.ok) return r;
    await db.current.put(STORE, { requestId: r.data.requestId, secret, code } satisfies Pending, PENDING);
    return { ok: true as const, requestId: r.data.requestId, expiresAt: r.data.expiresAt, qr: qrText(r.data.requestId, p.publicKey, secret), code };
  }, [nameMaxLength, format, secretBytes]);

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
      approvalSecret.current = null;
      let match: (r: DeviceRequest) => Promise<string | null>; // the secret that proves the request's key
      if ("qr" in input) {
        const q = parseQrText(input.qr);
        if (!q) return { ok: false as const, error: NO_QR };
        match = async (r) => (r.id === q.requestId && r.publicKey === q.publicKey ? q.secret : null);
      } else {
        const code = parseShortCode(input.code, format);
        if (!code) return { ok: false as const, error: NO_REQUEST };
        match = async (r) => ((await checkCodeSeal(code, r.publicKey, r.codeSeal)) ? code : null);
      }
      const list = await listDeviceRequests();
      if (!list.ok) return list;
      for (const r of list.data) {
        const secret = await match(r);
        if (secret) {
          approvalSecret.current = { requestId: r.id, secret };
          return { ok: true as const, request: r };
        }
      }
      return { ok: false as const, error: NO_REQUEST };
    },
    [format],
  );

  const approve = useCallback(
    async (request: DeviceRequest) => {
      const found = approvalSecret.current;
      if (!found || found.requestId !== request.id) return { ok: false as const, error: NO_REQUEST };
      const send = async (now: Extract<DeviceKeyStatus, { kind: "ready" }>) => {
        const wrapped = await wrapDataKey({ dataKey: now.dataKey, recipient: request.publicKey, userId, keyVersion: now.keyVersion });
        const seals = await sealsFor({ dataKey: now.dataKey, secret: found.secret, userId, publicKey: request.publicKey, keyVersion: now.keyVersion, wrapped });
        return approveDevice({ requestId: request.id, publicKey: request.publicKey, wrapped, keyVersion: now.keyVersion, proof: now.proof, ...seals });
      };
      const cur = current.current;
      if (cur.kind !== "ready") return { ok: false as const, error: NOT_READY };
      const r = await send(cur);
      if (!r.ok && r.error === KEY_CHANGED_ERROR) {
        await check(true); // the key changed on another device: take the new one, then try once more
        const now = current.current;
        if (now.kind !== "ready" || now.keyVersion === cur.keyVersion) return { ok: false as const, error: SOMETHING_WRONG };
        const again = await send(now);
        return again.ok ? { ok: true as const } : { ok: false as const, error: again.error === KEY_CHANGED_ERROR ? SOMETHING_WRONG : again.error };
      }
      if (r.ok) approvalSecret.current = null;
      return r.ok ? { ok: true as const } : { ok: false as const, error: r.error };
    },
    [userId, check],
  );

  const removeDevice = useCallback((deviceId: string) => rotate({ remove: deviceId, unknown: [] }), [rotate]);

  const dismissNotice = useCallback(() => setNotice(null), []);

  const startOver = useCallback(async () => {
    const p = pair.current;
    if (!p || !db.current) return { ok: false as const, error: SOMETHING_WRONG };
    for (let attempt = 0; attempt < 2; attempt++) {
      if (current.current.kind !== "needsApproval") return { ok: false as const, error: NOT_NEEDED };
      const version = unknownVersion.current;
      if (!version) return { ok: false as const, error: SOMETHING_WRONG };
      const keyVersion = version + 1;
      const dataKey = await newDataKey();
      const wrapped = await wrapDataKey({ dataKey, recipient: p.publicKey, userId, keyVersion });
      const proof = await keyProof(dataKey, userId, keyVersion);
      const secret = newDeviceSecret(secretBytes);
      const seals = await sealsFor({ dataKey, secret, userId, publicKey: p.publicKey, keyVersion, wrapped });
      const r = await startOverDevice({ publicKey: p.publicKey, name: deviceName(nameMaxLength), newKeyVersion: keyVersion, wrapped, proof, ...seals });
      if (!r.ok && r.error === KEY_CHANGED_ERROR && attempt === 0) {
        const again = await getThisDevice(p.publicKey); // the key changed meanwhile: learn the new version, once
        if (!again.ok || again.data.kind !== "unknown") return { ok: false as const, error: SOMETHING_WRONG };
        unknownVersion.current = again.data.keyVersion;
        continue;
      }
      if (!r.ok) return { ok: false as const, error: r.error === KEY_CHANGED_ERROR ? SOMETHING_WRONG : r.error };
      await db.current?.put(STORE, secret, SECRET);
      await db.current?.delete(STORE, PENDING);
      await db.current?.put(STORE, { deviceId: r.data.deviceId, keyVersion, wrapped } satisfies Cached, CACHE);
      verified.current = `${r.data.deviceId}:${keyVersion}`;
      set({ kind: "ready", dataKey, keyVersion, deviceId: r.data.deviceId, proof });
      return { ok: true as const };
    }
    return { ok: false as const, error: SOMETHING_WRONG };
  }, [userId, nameMaxLength, secretBytes, set]);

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
