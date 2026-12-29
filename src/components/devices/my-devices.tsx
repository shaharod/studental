"use client";
/**
 * Account Settings → My Devices: the devices that can read my patient names (Revision 4).
 * Each row: name, when it was added, when it was last used. "This Device" is marked.
 * Rename = pencil (any device). Remove = red trash (not this device): the data key is changed and
 * every name is locked again for the remaining devices, so the removed one can't read new names.
 */
import { useCallback, useEffect, useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { DetailParts, ItemRow, RowIconButton } from "@/components/settings/settings-parts";
import { Pill } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { PencilIcon, TrashIcon } from "@/components/ui/icons";
import { formatDay } from "@/lib/calendar/time";
import type { MyDevice } from "@/lib/devices/types";
import { listMyDevices, renameDevice } from "@/server/devices/actions";

type State = { kind: "loading" } | { kind: "ok"; devices: MyDevice[] } | { kind: "error"; message: string };

export function MyDevices({ timeZone, locale, nameMaxLength }: { timeZone: string; locale: string; nameMaxLength: number }) {
  const { status, notice } = useDeviceKey();
  const thisId = status.kind === "ready" ? status.deviceId : null;
  const [state, setState] = useState<State>({ kind: "loading" });
  const [renaming, setRenaming] = useState<MyDevice | null>(null);
  const [removing, setRemoving] = useState<MyDevice | null>(null);

  const load = useCallback(async () => {
    const r = await listMyDevices();
    setState(r.ok ? { kind: "ok", devices: r.data } : { kind: "error", message: r.error });
  }, []);

  useEffect(() => {
    let live = true;
    listMyDevices().then((r) => {
      if (live) setState(r.ok ? { kind: "ok", devices: r.data } : { kind: "error", message: r.error });
    });
    return () => {
      live = false;
    };
  }, [notice]); // an unknown device was just removed: show the list without it

  if (state.kind === "loading") return <Card className="p-4"><p className="text-subhead text-ink-2">Loading…</p></Card>;
  if (state.kind === "error") return <Card className="p-4"><p role="alert" className="text-subhead text-danger">{state.message}</p></Card>;

  // This device first, then the others by last use (newest first).
  const devices = [...state.devices].sort((a, b) =>
    a.id === thisId ? -1 : b.id === thisId ? 1 : Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt),
  );
  const now = new Date().toISOString();
  const day = (iso: string) => formatDay(iso, now, timeZone, locale);

  return (
    <>
      <Card>
        <ul aria-label="My devices">
          {devices.map((d) => {
            const mine = d.id === thisId;
            return (
              <ItemRow
                key={d.id}
                name={d.name}
                mark={mine && <Pill>This Device</Pill>}
                detail={<DetailParts parts={[`Added ${day(d.addedAt)}`, `Last used ${day(d.lastSeenAt)}`]} />}
              >
                <RowIconButton label={`Rename ${d.name}`} tip="Rename" onClick={() => setRenaming(d)}>
                  <PencilIcon />
                </RowIconButton>
                {!mine && (
                  <RowIconButton label={`Remove ${d.name}`} tip="Remove" danger onClick={() => setRemoving(d)} disabled={status.kind !== "ready"}>
                    <TrashIcon />
                  </RowIconButton>
                )}
              </ItemRow>
            );
          })}
        </ul>
      </Card>
      {renaming && (
        <RenameDialog
          device={renaming}
          maxLength={nameMaxLength}
          onClose={() => setRenaming(null)}
          onDone={() => {
            setRenaming(null);
            void load();
          }}
        />
      )}
      {removing && (
        <RemoveDialog
          device={removing}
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

function RenameDialog({ device, maxLength, onClose, onDone }: { device: MyDevice; maxLength: number; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(device.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    const r = await renameDevice({ deviceId: device.id, name: clean });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone();
  }

  return (
    <Dialog title="Rename Device" onClose={() => !busy && onClose()} narrow>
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

function RemoveDialog({ device, onClose, onDone }: { device: MyDevice; onClose: () => void; onDone: () => void }) {
  const { removeDevice } = useDeviceKey();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const r = await removeDevice(device.id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone();
  }

  return (
    <Dialog title={`Remove ${device.name}?`} onClose={() => !busy && onClose()} narrow>
      <div className="flex flex-col gap-3 text-subhead text-ink">
        <p>It won&apos;t be able to read new patient names. Names already on it are deleted the next time it goes online.</p>
        <p className="text-ink-2">To use it again later, log in on it and approve it from this list.</p>
        {busy && <p role="status" className="text-ink-2">Locking your patient names again…</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="plain" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="destructive" onClick={remove} disabled={busy}>Remove</Button>
        </div>
      </div>
    </Dialog>
  );
}
