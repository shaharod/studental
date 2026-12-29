"use client";
/**
 * Account Settings → My Devices: the devices that can read my patient names (Revision 4).
 * Each row: name, when it was added, when it was last used. "This Device" is marked.
 * Rename = pencil (any device). Remove = red trash (not this device): the data key is changed and
 * every name is locked again for the remaining devices, so the removed one can't read new names.
 */
import { useCallback, useEffect, useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { Button, Dialog } from "@/components/ui/dialog";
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

  if (state.kind === "loading") return <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>;
  if (state.kind === "error") return <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.message}</p>;

  // This device first, then the others by last use (newest first).
  const devices = [...state.devices].sort((a, b) =>
    a.id === thisId ? -1 : b.id === thisId ? 1 : Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt),
  );
  const now = new Date().toISOString();
  const day = (iso: string) => formatDay(iso, now, timeZone, locale);

  return (
    <>
      <ul aria-label="My devices" className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {devices.map((d) => {
          const mine = d.id === thisId;
          return (
            <li key={d.id} className="flex items-center gap-1 py-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span className="truncate">{d.name}</span>
                  {mine && (
                    <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-normal text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      This Device
                    </span>
                  )}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Added {day(d.addedAt)} · Last used {day(d.lastSeenAt)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRenaming(d)}
                aria-label={`Rename ${d.name}`}
                title="Rename"
                className="inline-flex shrink-0 items-center justify-center rounded-md p-2 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <PencilIcon />
              </button>
              {!mine && (
                <button
                  type="button"
                  onClick={() => setRemoving(d)}
                  aria-label={`Remove ${d.name}`}
                  title="Remove"
                  disabled={status.kind !== "ready"}
                  className="inline-flex shrink-0 items-center justify-center rounded-md p-2 text-red-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-950"
                >
                  <TrashIcon />
                </button>
              )}
            </li>
          );
        })}
      </ul>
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
      <div className="flex flex-col gap-3 text-sm">
        <p>It won&apos;t be able to read new patient names. Names already on it are deleted the next time it goes online.</p>
        <p className="text-zinc-600 dark:text-zinc-400">To use it again later, log in on it and approve it from this list.</p>
        {busy && <p role="status" className="text-zinc-600 dark:text-zinc-400">Locking your patient names again…</p>}
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" onClick={remove} disabled={busy}>Remove</Button>
        </div>
      </div>
    </Dialog>
  );
}
