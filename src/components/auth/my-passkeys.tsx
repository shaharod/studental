"use client";
/**
 * Account Settings → Passkeys (Revision 4 step 2): log in with Face ID, fingerprint or the phone's
 * PIN. Each row: name, added, last used. Rename = pencil, remove = red trash. "Add a Passkey"
 * makes one on this device.
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { DetailParts, ItemRow, RowIconButton, SettingsError, SettingsText } from "@/components/settings/settings-parts";
import { Card, CardRow } from "@/components/ui/card";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { Icon } from "@/components/ui/icons";
import { formatDay } from "@/lib/calendar/time";
import type { MyPasskey } from "@/lib/auth/passkey-types";
import { deletePasskey, listMyPasskeys, renamePasskey } from "@/server/auth/passkey-actions";
import { addPasskeyHere } from "./add-passkey";
import { usePasskeysSupported } from "./use-passkeys-supported";
import { useT } from "@/lib/i18n/client";

type State = { kind: "loading" } | { kind: "ok"; passkeys: MyPasskey[] } | { kind: "error"; message: string };

export function MyPasskeys(props: { timeZone: string; locale: string; nameMaxLength: number; maxPerUser: number }) {
  const supported = usePasskeysSupported();
  const t = useT();
  const router = useRouter();
  const K = t.auth.passkeys;
  const LOAD_ERROR = K.loadError;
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
  }, [LOAD_ERROR]);

  useEffect(() => {
    let live = true;
    listMyPasskeys().then(
      (passkeys) => live && setState({ kind: "ok", passkeys }),
      () => live && setState({ kind: "error", message: LOAD_ERROR }),
    );
    return () => {
      live = false;
    };
  }, [LOAD_ERROR]);

  async function add() {
    setAdding(true);
    setAddError(undefined);
    const r = await addPasskeyHere(t.auth.tryAgain);
    setAdding(false);
    if (r === "cancelled") return;
    if (!r.ok) return setAddError(r.error);
    void load();
    router.refresh(); // the count in Account Settings' list
  }

  if (state.kind === "loading") return <Card className="p-4"><p className="text-subhead text-ink-2">{t.common.loading}</p></Card>;
  if (state.kind === "error") return <Card className="p-4"><p role="alert" className="text-subhead text-danger">{state.message}</p></Card>;

  const now = new Date().toISOString();
  const day = (iso: string) => formatDay(iso, now, props.timeZone, props.locale);
  const full = state.passkeys.length >= props.maxPerUser;

  return (
    <>
      <Card>
        {state.passkeys.length === 0 ? (
          <p className="px-4 py-3 text-body text-ink-2">{K.none}</p>
        ) : (
          <ul aria-label={K.listLabel}>
            {state.passkeys.map((p) => (
              <ItemRow
                key={p.id}
                avatar={<Icon name="key" />}
                name={p.name}
                detail={<DetailParts parts={[K.added(day(p.createdAt)), p.lastUsedAt ? K.lastUsed(day(p.lastUsedAt)) : K.notUsed]} />}
              >
                <RowIconButton label={K.renameWho(p.name)} tip={K.rename} onClick={() => setRenaming(p)}>
                  <Icon name="pencil" size={16} />
                </RowIconButton>
                <RowIconButton label={K.removeWho(p.name)} tip={K.remove} danger onClick={() => setRemoving(p)}>
                  <Icon name="trash" size={16} />
                </RowIconButton>
              </ItemRow>
            ))}
          </ul>
        )}
      </Card>
      {supported ? (
        <>
          <Card>
            <CardRow
              icon={<Icon name="keyPlus" size={18} />}
              label={<span className="text-link">{adding ? "…" : K.add}</span>}
              onClick={add}
              disabled={adding || full}
            />
          </Card>
          {full && <SettingsText below>{K.max(props.maxPerUser)}</SettingsText>}
          {addError && <SettingsError inset>{addError}</SettingsError>}
        </>
      ) : (
        <SettingsText>{K.unsupported}</SettingsText>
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
            router.refresh(); // the count in Account Settings' list
          }}
        />
      )}
    </>
  );
}

function RenameDialog({ passkey, maxLength, onClose, onDone }: { passkey: MyPasskey; maxLength: number; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const K = t.auth.passkeys;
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
    <Dialog title={K.renameTitle} onClose={() => !busy && onClose()} narrow>
      <form onSubmit={save} className="flex flex-col gap-3 text-subhead text-ink">
        <TextField label={K.name} value={name} onChange={(e) => setName(e.target.value)} required maxLength={maxLength} autoComplete="off" />
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="plain" onClick={onClose} disabled={busy}>{t.common.cancel}</Button>
          <Button type="submit" variant="filled" disabled={busy || name.trim() === ""}>{t.common.save}</Button>
        </div>
      </form>
    </Dialog>
  );
}

function RemoveDialog({ passkey, onClose, onDone }: { passkey: MyPasskey; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const K = t.auth.passkeys;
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
    <Dialog title={K.removeTitle(passkey.name)} onClose={() => !busy && onClose()} narrow>
      <div className="flex flex-col gap-3 text-subhead text-ink">
        <p>{K.removeBody}</p>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="plain" onClick={onClose} disabled={busy}>{t.common.cancel}</Button>
          <Button variant="destructive" onClick={remove} disabled={busy}>{K.remove}</Button>
        </div>
      </div>
    </Dialog>
  );
}
