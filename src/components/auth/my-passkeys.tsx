"use client";
/**
 * Account Settings → Passkeys (Revision 4 step 2): log in with Face ID, fingerprint or the phone's
 * PIN. Each row: name, added, last used. Rename = pencil, remove = red trash. "Add a Passkey"
 * makes one on this device.
 */
import { useCallback, useEffect, useState } from "react";
import { DetailParts, ItemRow, RowIconButton } from "@/components/settings/settings-parts";
import { Card } from "@/components/ui/card";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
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

  if (state.kind === "loading") return <Card className="p-4"><p className="text-subhead text-ink-2">Loading…</p></Card>;
  if (state.kind === "error") return <Card className="p-4"><p role="alert" className="text-subhead text-danger">{state.message}</p></Card>;

  const now = new Date().toISOString();
  const day = (iso: string) => formatDay(iso, now, props.timeZone, props.locale);
  const full = state.passkeys.length >= props.maxPerUser;

  return (
    <>
      <Card>
        {state.passkeys.length === 0 ? (
          <p className="px-4 py-3 text-body text-ink-2">No passkeys yet.</p>
        ) : (
          <ul aria-label="My passkeys">
            {state.passkeys.map((p) => (
              <ItemRow
                key={p.id}
                name={p.name}
                detail={<DetailParts parts={[`Added ${day(p.createdAt)}`, p.lastUsedAt ? `Last used ${day(p.lastUsedAt)}` : "Not used yet"]} />}
              >
                <RowIconButton label={`Rename ${p.name}`} tip="Rename" onClick={() => setRenaming(p)}>
                  <PencilIcon />
                </RowIconButton>
                <RowIconButton label={`Remove ${p.name}`} tip="Remove" danger onClick={() => setRemoving(p)}>
                  <TrashIcon />
                </RowIconButton>
              </ItemRow>
            ))}
          </ul>
        )}
      </Card>
      {supported ? (
        <div className="flex flex-col items-start gap-2">
          <Button variant="filled" onClick={add} disabled={adding || full}>
            {adding ? "…" : "Add a Passkey"}
          </Button>
          {full && (
            <p className="text-footnote text-ink-2">You can keep up to {props.maxPerUser} passkeys. Remove one to add another.</p>
          )}
          {addError && <p role="alert" className="text-subhead text-danger">{addError}</p>}
        </div>
      ) : (
        <p className="text-subhead text-ink-2">This browser can&apos;t make passkeys. Try Safari or Chrome on your phone.</p>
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
      <form onSubmit={save} className="flex flex-col gap-3 text-subhead text-ink">
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={maxLength} autoComplete="off" />
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="plain" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="filled" disabled={busy || name.trim() === ""}>Save</Button>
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
      <div className="flex flex-col gap-3 text-subhead text-ink">
        <p>You won&apos;t be able to log in with it any more. You can still log in with your email and password.</p>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="plain" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="destructive" onClick={remove} disabled={busy}>Remove</Button>
        </div>
      </div>
    </Dialog>
  );
}
