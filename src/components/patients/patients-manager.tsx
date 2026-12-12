"use client";
/**
 * My patients: each code the server knows (mine only), with the name and phone
 * kept on THIS device. Plus the backup file: save it somewhere safe, load it on a new phone.
 * Sync itself (Revision 3) is set up on the Account page; here, a line says whether names sync.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { backupFileName, backupWorkbook, makeBackup, parseBackupFile, XLSX_MIME } from "@/lib/patients/backup";
import type { CalendarSettings, PatientCode } from "@/lib/calendar/types";
import { listPatientCodes } from "@/server/calendar/actions";
import { getPatientSync } from "@/server/patients/sync-actions";
import { useLocalPatients } from "./use-local-patients";
import type { LocalPatient } from "@/lib/patients/backup";

type Row = { patientId: string; code: string };

export function PatientsManager({ settings, userId }: { settings: CalendarSettings; userId: string }) {
  const local = useLocalPatients(settings, userId);
  /** Sync on for my account (maybe set up on another device); null while loading. */
  const [accountSync, setAccountSync] = useState<boolean | null>(null);
  const [codes, setCodes] = useState<PatientCode[] | null>(null);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listPatientCodes().then((r) => (r.ok ? setCodes(r.data) : setError(r.error)));
    getPatientSync().then((r) => r.ok && setAccountSync(r.data.on));
  }, []);

  // My patients, as the server knows them: the same list on every device. (Names this device
  // has for patients the server no longer shows me, e.g. from before joining my partner, aren't
  // listed: they can't sync. They stay in the backup file.)
  const rows: Row[] = (codes ?? [])
    .filter((c) => c.ownerUserId === userId)
    .map((c) => ({ patientId: c.id, code: c.code }));

  async function exportBackup() {
    setError(undefined);
    const now = new Date();
    // The sheet is locked with a random password that is never kept: nobody can unlock it.
    const lock = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    const bytes = backupWorkbook(makeBackup(userId, local.patients, now), lock);
    const name = backupFileName(settings.backupFilePrefix, now, settings.timeZone);
    const file = new File([bytes as BlobPart], name, { type: XLSX_MIME });
    // Phones: the share sheet ("Save to Files"). Elsewhere (or over plain http): a download.
    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        setMessage("Backup ready. Keep it somewhere only you can open.");
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage(`Saved ${name}. Keep it somewhere only you can open.`);
  }

  async function importBackup(file: File) {
    setError(undefined);
    setMessage(undefined);
    const parsed = parseBackupFile(new Uint8Array(await file.arrayBuffer()), userId);
    if (!parsed.ok) return setError(parsed.error);
    const { added, updated } = await local.importPatients(parsed.backup.patients);
    setMessage(`Backup loaded: ${added} added, ${updated} updated.`);
  }

  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Row | null>(null);
  const q = query.trim().toLocaleLowerCase();
  const shown = q
    ? rows.filter((r) => {
        const p = local.byId.get(r.patientId);
        return [r.code, p?.name ?? "", p?.phone ?? ""].some((v) => v.toLocaleLowerCase().includes(q));
      })
    : rows;

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold">My Patients</h2>
          {rows.length > 0 && <span className="text-sm text-zinc-500 dark:text-zinc-400">{rows.length}</span>}
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {local.syncOnHere ? (
            "Names and phones are synced, locked, to your other devices. Your partner sees only the code."
          ) : accountSync ? (
            <>
              Names are hidden on this device.{" "}
              <Link href="/account" className="font-medium text-zinc-900 underline dark:text-zinc-100">
                Add this device in Account
              </Link>
              . Your partner sees only the code.
            </>
          ) : (
            <>
              Names and phones stay only on this device. To see them on your other devices,{" "}
              <Link href="/account" className="font-medium text-zinc-900 underline dark:text-zinc-100">
                turn on sync in Account
              </Link>
              . Your partner sees only the code.
            </>
          )}
        </p>
        {local.unavailable && (
          <p role="alert" className="text-sm text-red-700">This browser won&apos;t store patient names (private window?).</p>
        )}
        {codes === null || !(local.ready || local.unavailable) ? (
          <p className="text-sm">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm">No patients yet. Book a patient on the calendar to get a code.</p>
        ) : (
          <>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone or code"
              aria-label="Search patients"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
            />
            {shown.length === 0 ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">No patient matches.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
                {shown.map((r) => (
                  <PatientRow key={r.patientId} row={r} saved={local.byId.get(r.patientId)} onEdit={() => setEditing(r)} />
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">Backup</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {local.syncOnHere
            ? "Keep a backup file too, in case you lose your recovery key. Save one regularly (Files, iCloud Drive, Google Drive). "
            : "The names exist only on this device. Save a backup file regularly (Files, iCloud Drive, Google Drive), and load it on a new device. "}
          It&apos;s an Excel file you can open and read, but not change: a changed
          file can&apos;t be loaded. To work with the list, copy it into a new file.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={exportBackup} disabled={!local.ready}>Save backup file</Button>
          <Button onClick={() => fileInput.current?.click()} disabled={!local.ready}>Load backup file</Button>
          <input
            suppressHydrationWarning // Chrome on iPhone adds its own attribute here (see ui/form.tsx)
            ref={fileInput}
            type="file"
            accept={`.xlsx,${XLSX_MIME},.json,application/json`}
            className="hidden"
            aria-label="Backup file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importBackup(f);
              e.target.value = "";
            }}
          />
        </div>
        {message && <p role="status" className="text-sm text-green-800 dark:text-green-300">{message}</p>}
        <FormError message={error} />
      </section>

      {editing && (
        <EditPatientDialog
          // The key changes when the saved copy changes, so the fields refill (e.g. after loading a backup).
          key={`${editing.patientId}-${local.byId.get(editing.patientId)?.updatedAt ?? 0}`}
          row={editing}
          local={local}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            setMessage(text);
          }}
        />
      )}
    </div>
  );
}

/** One patient: the name (or "No name yet"), the code, and the phone (tap to call). */
function PatientRow({ row, saved, onEdit }: { row: Row; saved?: LocalPatient; onEdit: () => void }) {
  return (
    <li className="flex items-center gap-3 py-3 text-sm" aria-label={`Patient ${row.code}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {saved?.name ? (
          <span className="truncate text-base font-medium">{saved.name}</span>
        ) : (
          <span className="text-base text-zinc-400 italic dark:text-zinc-500">No name yet</span>
        )}
        <span className="flex flex-wrap gap-x-3 text-zinc-600 dark:text-zinc-400">
          <span className="font-mono" dir="ltr">{row.code}</span>
          {saved?.phone && (
            <a href={`tel:${saved.phone}`} className="text-blue-700 underline dark:text-blue-300" dir="ltr">
              {saved.phone}
            </a>
          )}
        </span>
      </div>
      <Button className="py-1.5" onClick={onEdit} aria-label={`Edit ${row.code}`}>Edit</Button>
    </li>
  );
}

/** Change a patient's name and phone (synced to my other devices when sync is on). */
function EditPatientDialog({
  row,
  local,
  onClose,
  onSaved,
}: {
  row: Row;
  local: ReturnType<typeof useLocalPatients>;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const saved = local.byId.get(row.patientId);
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");

  return (
    <Dialog title={`Patient ${row.code}`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Field label="Patient name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        <Field label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" dir="ltr" />
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          {local.syncOnHere
            ? "Saved on this device, and sent locked to your other devices. Nobody else can read it."
            : "Saved only on this device. Never sent to the server."}
        </p>
        <Button
          variant="primary"
          onClick={async () => {
            await local.save({ patientId: row.patientId, code: row.code, name, phone });
            onSaved(local.syncOnHere ? `${row.code} saved on all your devices.` : `${row.code} saved on this device.`);
          }}
        >
          Save
        </Button>
      </div>
    </Dialog>
  );
}
