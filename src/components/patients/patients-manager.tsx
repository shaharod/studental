"use client";
/**
 * My patients: each code the server knows (mine only), with the name and phone
 * kept on THIS device. Plus the backup file: save it somewhere safe, load it on a new phone.
 */
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { backupFileName, makeBackup, parseBackup } from "@/lib/patients/backup";
import type { CalendarSettings, PatientCode } from "@/lib/calendar/types";
import { listPatientCodes } from "@/server/calendar/actions";
import { useLocalPatients } from "./use-local-patients";

type Row = { patientId: string; code: string; onServer: boolean };

export function PatientsManager({ settings, userId }: { settings: CalendarSettings; userId: string }) {
  const local = useLocalPatients(settings.localDbName, userId);
  const [codes, setCodes] = useState<PatientCode[] | null>(null);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listPatientCodes().then((r) => (r.ok ? setCodes(r.data) : setError(r.error)));
  }, []);

  // My patients on the server, plus any on this device the server no longer has.
  const mine = (codes ?? []).filter((c) => c.ownerUserId === userId);
  const rows: Row[] = [
    ...mine.map((c) => ({ patientId: c.id, code: c.code, onServer: true })),
    ...local.patients
      .filter((p) => !mine.some((c) => c.id === p.patientId))
      .map((p) => ({ patientId: p.patientId, code: p.code, onServer: false })),
  ];

  async function exportBackup() {
    setError(undefined);
    const now = new Date();
    const text = JSON.stringify(makeBackup(userId, local.patients, now), null, 2);
    const name = backupFileName(settings.backupFilePrefix, now);
    const file = new File([text], name, { type: "application/json" });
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
    const parsed = parseBackup(await file.text(), userId);
    if (!parsed.ok) return setError(parsed.error);
    const { added, updated } = await local.importPatients(parsed.backup.patients);
    setMessage(`Backup loaded: ${added} added, ${updated} updated.`);
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">My patients</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Names and phones are stored only on this device. Your partner and other devices see only the code.
        </p>
        {local.unavailable && (
          <p role="alert" className="text-sm text-red-700">This browser won&apos;t store patient names (private window?).</p>
        )}
        {codes === null || !(local.ready || local.unavailable) ? (
          <p className="text-sm">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm">No patients yet. Book a patient on the calendar to get a code.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
            {rows.map((r) => (
              // The key changes when the saved copy changes, so the fields refill (e.g. after loading a backup).
              <PatientRow key={`${r.patientId}-${local.byId.get(r.patientId)?.updatedAt ?? 0}`} row={r} local={local} onSaved={() => setMessage(`${r.code} saved on this device.`)} />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">Backup</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          If this phone is lost or its browser data is cleared, the names are gone unless you have a backup file.
          Save one regularly, to a place only you can open (Files, iCloud Drive, Google Drive).
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={exportBackup} disabled={!local.ready}>Save backup file</Button>
          <Button onClick={() => fileInput.current?.click()} disabled={!local.ready}>Load backup file</Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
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
    </div>
  );
}

function PatientRow({
  row,
  local,
  onSaved,
}: {
  row: Row;
  local: ReturnType<typeof useLocalPatients>;
  onSaved: () => void;
}) {
  const saved = local.byId.get(row.patientId);
  const [name, setName] = useState(saved?.name ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");

  const input = "min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900";
  return (
    <li className="flex flex-wrap items-center gap-2 py-3 text-sm">
      <span className="w-20 font-mono" dir="ltr">{row.code}</span>
      <input className={input} aria-label={`Name for ${row.code}`} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
      <input className={input} aria-label={`Phone for ${row.code}`} placeholder="Phone" type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <Button
        className="py-1.5"
        onClick={async () => {
          await local.save({ patientId: row.patientId, code: row.code, name, phone });
          onSaved();
        }}
      >
        Save
      </Button>
      {!row.onServer && (
        <Button variant="danger" className="py-1.5" onClick={() => local.remove(row.patientId)}>
          Delete
        </Button>
      )}
    </li>
  );
}
