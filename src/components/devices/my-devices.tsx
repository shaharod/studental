"use client";
/**
 * Account Settings → My Devices: the devices that can read my patient names (Revision 4).
 * Each row: name, when it was added, when it was last used. "This Device" is marked.
 * Rename = pencil (any device). Remove = red trash (not this device): the data key is changed and
 * every name is locked again for the remaining devices, so the removed one can't read new names.
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { NamesInApp } from "@/components/devices/names-in-app";
import { DetailParts, ItemRow, RowIconButton } from "@/components/settings/settings-parts";
import { Card, CardRow } from "@/components/ui/card";
import { Button, Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { Icon, type IconName } from "@/components/ui/icons";
import { formatDay } from "@/lib/calendar/time";
import type { MyDevice } from "@/lib/devices/types";
import { listMyDevices, renameDevice } from "@/server/devices/actions";
import { useT } from "@/lib/i18n/client";

/** A phone or a computer, by the device's name ("iPhone · Safari"); a name that says neither gets both. */
function deviceIcon(name: string): IconName {
  if (/iphone|ipad|android|phone|mobile|tablet|טלפון|אייפון/i.test(name)) return "mobile";
  if (/mac|windows|linux|laptop|computer|chromebook|\bpc\b|מחשב/i.test(name)) return "laptop";
  return "devices";
}

type State = { kind: "loading" } | { kind: "ok"; devices: MyDevice[] } | { kind: "error"; message: string };

export function MyDevices({ timeZone, locale, nameMaxLength }: { timeZone: string; locale: string; nameMaxLength: number }) {
  const { status, notice } = useDeviceKey();
  const t = useT();
  const router = useRouter();
  const L = t.devices.list;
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
    if (notice) router.refresh(); // the count in Account Settings' list
    listMyDevices().then((r) => {
      if (live) setState(r.ok ? { kind: "ok", devices: r.data } : { kind: "error", message: r.error });
    });
    return () => {
      live = false;
    };
  }, [notice, router]); // an unknown device was just removed: show the list without it

  if (state.kind === "loading") return <Card className="p-4"><p className="text-subhead text-ink-2">{t.common.loading}</p></Card>;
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
        <ul aria-label={L.label}>
          {devices.map((d) => {
            const mine = d.id === thisId;
            return (
              <ItemRow
                key={d.id}
                avatar={<Icon name={deviceIcon(d.name)} />}
                name={d.name}
                mark={mine && L.thisDevice}
                detail={<DetailParts parts={[L.added(day(d.addedAt)), L.lastUsed(day(d.lastSeenAt))]} />}
              >
                <RowIconButton label={L.renameWho(d.name)} tip={L.rename} onClick={() => setRenaming(d)}>
                  <Icon name="pencil" size={16} />
                </RowIconButton>
                {!mine && (
                  <RowIconButton label={L.removeWho(d.name)} tip={L.remove} danger onClick={() => setRemoving(d)} disabled={status.kind !== "ready"}>
                    <Icon name="trash" size={16} />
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
            router.refresh(); // the count in Account Settings' list
          }}
        />
      )}
    </>
  );
}

/** The way to Approve a Device; while names are off, a device not added yet gets Add This Device (no banner asks for it then). A phone browser can't approve: it says where names are instead. */
export function ApproveDeviceRow({ href, addHref }: { href: string; addHref: string }) {
  const { phoneBrowser, namesOn, status } = useDeviceKey();
  const D = useT().devices;
  const L = D.list;
  if (phoneBrowser) return <NamesInApp devices className="px-3.5" />;
  if (!namesOn && status.kind === "needsApproval") {
    return (
      <Card>
        <CardRow href={addHref} icon={<Icon name="qr" size={18} />} label={D.titles.add} />
      </Card>
    );
  }
  return (
    <Card>
      <CardRow href={href} icon={<Icon name="qr" size={18} />} label={L.approveRow} detail={L.approveDetail} />
    </Card>
  );
}

function RenameDialog({ device, maxLength, onClose, onDone }: { device: MyDevice; maxLength: number; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const L = t.devices.list;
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
    <Dialog title={L.renameTitle} onClose={() => !busy && onClose()} narrow>
      <form onSubmit={save} className="flex flex-col gap-3 text-subhead text-ink">
        <TextField label={L.name} value={name} onChange={(e) => setName(e.target.value)} required maxLength={maxLength} autoComplete="off" />
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="plain" onClick={onClose} disabled={busy}>{t.common.cancel}</Button>
          <Button type="submit" variant="filled" disabled={busy || name.trim() === ""}>{t.common.save}</Button>
        </div>
      </form>
    </Dialog>
  );
}

function RemoveDialog({ device, onClose, onDone }: { device: MyDevice; onClose: () => void; onDone: () => void }) {
  const { removeDevice } = useDeviceKey();
  const t = useT();
  const L = t.devices.list;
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
    <Dialog title={L.removeTitle(device.name)} onClose={() => !busy && onClose()} narrow>
      <div className="flex flex-col gap-3 text-subhead text-ink">
        <p>{L.removeBody}</p>
        <p className="text-ink-2">{L.removeAgain}</p>
        {busy && <p role="status" className="text-ink-2">{L.relocking}</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="plain" onClick={onClose} disabled={busy}>{t.common.cancel}</Button>
          <Button variant="destructive" onClick={remove} disabled={busy}>{L.remove}</Button>
        </div>
      </div>
    </Dialog>
  );
}
