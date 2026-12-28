"use client";
/**
 * Account Settings → Passkeys (Revision 4 step 2): log in with Face ID, fingerprint or the phone's
 * PIN. Each row: name, added, last used. Rename = pencil, remove = red trash. "Add a Passkey"
 * makes one on this device.
 */
import { useCallback, useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { formatDay } from "@/lib/calendar/time";
import type { MyPasskey } from "@/lib/auth/passkey-types";
import { deletePasskey, listMyPasskeys, renamePasskey } from "@/server/auth/passkey-actions";
import { addPasskeyHere } from "./add-passkey";
import { usePasskeysSupported } from "./use-passkeys-supported";

type State = { kind: "loading" } | { kind: "ok"; passkeys: MyPasskey[] } | { kind: "error"; message: string };
const LOAD_ERROR = "Couldn't load your passkeys. Please try again.";

export function MyPasskeys(props: { timeZone: string; locale: string; nameMaxLength: number; maxPerUser: number }) {
  const supported = usePasskeysSupported();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [renaming, setRenaming] = useState<MyPasskey | null>(null);
  const [removing, setRemoving] = useState<MyPasskey | null>(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string>();

  const load = useCallback(async () => {
    try {
      setState({ kind: "ok", passkeys: await listMyPasskeys() });
    } catch {
      setState({ kind: "error", message: LOAD_ERROR });
    }
  }, []);

  useEffect(() => {
    let live = true;
    listMyPasskeys().then(
      (passkeys) => live && setState({ kind: "ok", passkeys }),
      () => live && setState({ kind: "error", message: LOAD_ERROR }),
    );
    return () => {
      live = false;
    };
  }, []);

  async function add() {
    setAdding(true);
    setAddError(undefined);
    const r = await addPasskeyHere();
    setAdding(false);
    if (r === "cancelled") return;
    if (!r.ok) return setAddError(r.error);
    void load();
  }

  if (state.kind === "loading") return <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>;
  if (state.kind === "error") return <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.message}</p>;

  const now = new Date().toISOString();
  const day = (iso: string) => formatDay(iso, now, props.timeZone, props.locale);
  const full = state.passkeys.length >= props.maxPerUser;

  return (
    <>
      {state.passkeys.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">No passkeys yet.</p>
      ) : (
        <ul aria-label="My passkeys" className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {state.passkeys.map((p) => (
            <li key={p.id} className="flex items-center gap-1 py-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{p.name}</span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Added {day(p.createdAt)} · {p.lastUsedAt ? `Last used ${day(p.lastUsedAt)}` : "Not used yet"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRenaming(p)}
                aria-label={`Rename ${p.name}`}
                title="Rename"
                className="inline-flex shrink-0 items-center justify-center rounded-md p-2 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <PencilIcon />
              </button>
              <button
                type="button"
                onClick={() => setRemoving(p)}
                aria-label={`Remove ${p.name}`}
                title="Remove"
                className="inline-flex shrink-0 items-center justify-center rounded-md p-2 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950"
              >
                <TrashIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      {supported ? (
        <div className="flex flex-col gap-2">
          <Button variant="primary" onClick={add} disabled={adding || full}>
            {adding ? "…" : "Add a Passkey"}
          </Button>
          {full && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">You can keep up to {props.maxPerUser} passkeys. Remove one to add another.</p>
          )}
          {addError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{addError}</p>}
        </div>
      ) : (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">This browser can&apos;t make passkeys. Try Safari or Chrome on your phone.</p>
      )}
      {renaming && (
        <RenameDialog
          passkey={renaming}
          maxLength={props.nameMaxLength}
          onClose={() => setRenaming(null)}
          onDone={() => {
            setRenaming(null);
            void load();
          }}
        />
      )}
      {removing && (
        <RemoveDialog
          passkey={removing}
          onClose={() => setRemoving(null)}
          onDone={() => {
            setRemoving(null);
            void load();
          }}
        />
      )}
    </>
  );
}

function RenameDialog({ passkey, maxLength, onClose, onDone }: { passkey: MyPasskey; maxLength: number; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(passkey.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    const r = await renamePasskey(passkey.id, clean);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone();
  }

  return (
    <Dialog title="Rename Passkey" onClose={() => !busy && onClose()} narrow>
      <form onSubmit={save} className="flex flex-col gap-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-medium">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={maxLength}
            autoComplete="off"
            className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy || name.trim() === ""}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

function RemoveDialog({ passkey, onClose, onDone }: { passkey: MyPasskey; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const r = await deletePasskey(passkey.id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone();
  }

  return (
    <Dialog title={`Remove ${passkey.name}?`} onClose={() => !busy && onClose()} narrow>
      <div className="flex flex-col gap-3 text-sm">
        <p>You won&apos;t be able to log in with it any more. You can still log in with your email and password.</p>
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" onClick={remove} disabled={busy}>Remove</Button>
        </div>
      </div>
    </Dialog>
  );
}
