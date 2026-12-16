"use client";
/**
 * My patients: each code the server knows (mine only), with the name and phone
 * kept on THIS device. Export: a readable Excel copy of the list and the appointments (stage B4).
 * Plus the backup file (hidden for now): save it somewhere safe, load it on a new phone.
 * Sync itself (Revision 3) is set up on Account Settings; here, a line says whether names sync.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { SpreadsheetIcon, TwinsIcon } from "@/components/ui/icons";
import { APP_ROUTES, accountScreenRoute, patientRoute } from "@/lib/app-routes";
import { exportFileName, exportRows, exportWorkbook } from "@/lib/patients/export";
import { backupFileName, backupWorkbook, makeBackup, parseBackupFile, XLSX_MIME } from "@/lib/patients/backup";
import type { CalendarSettings, PatientCode } from "@/lib/calendar/types";
import { listPatientCodes } from "@/server/calendar/actions";
import { listMyPatientsWithVisits } from "@/server/patients/patient-actions";
import { getPatientSync } from "@/server/patients/sync-actions";
import { saveFile } from "./save-file";
import { FindDuplicatesDialog } from "./duplicates";
import { useLocalPatients } from "./use-local-patients";
import { PATIENT_COPIES } from "./offline-keys";
import { useConnection } from "@/components/offline/connection";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { withOfflineCopy } from "@/lib/offline/copy";
import type { CopyResult } from "@/lib/offline/types";
import { NOT_SAVED_OFFLINE } from "@/lib/form-messages";
import type { LocalPatient } from "@/lib/patients/backup";

/** The small buttons by the title: an icon with a tiny word under it, all the same size. */
const iconWordBtn =
  "inline-flex h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-200 dark:hover:bg-zinc-800";

type Row = { patientId: string; code: string };

export function PatientsManager({ settings, userId }: { settings: CalendarSettings; userId: string }) {
  const local = useLocalPatients(settings, userId);
  /** Sync on for my account (maybe set up on another device); null while loading. */
  const [accountSync, setAccountSync] = useState<boolean | null>(null);
  const [codes, setCodes] = useState<PatientCode[] | null>(null);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);

  // Through the device copy (O1): offline, the list saved earlier shows.
  const { reportCopy } = useConnection();
  const { guard } = useNeedsInternet();
  const applyCodes = useCallback(
    (r: CopyResult<PatientCode[]>) => {
      if (r.ok) {
        setCodes(r.data);
        if (r.savedAt !== null) reportCopy(r.savedAt);
      } else setError(r.offline ? NOT_SAVED_OFFLINE : r.error);
    },
    [reportCopy],
  );
  const loadCodes = useCallback(async () => {
    applyCodes(await withOfflineCopy(userId, PATIENT_COPIES.codes, listPatientCodes));
  }, [userId, applyCodes]);
  useEffect(() => {
    withOfflineCopy(userId, PATIENT_COPIES.codes, listPatientCodes).then(applyCodes);
    withOfflineCopy(userId, PATIENT_COPIES.sync, getPatientSync).then((r) => r.ok && setAccountSync(r.data.on));
  }, [userId, applyCodes]);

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
    const saved = await saveFile(new File([bytes as BlobPart], name, { type: XLSX_MIME }));
    if (saved === "shared") setMessage("Backup ready. Keep it somewhere only you can open.");
    if (saved === "downloaded") setMessage(`Saved ${name}. Keep it somewhere only you can open.`);
  }

  async function importBackup(file: File) {
    setError(undefined);
    setMessage(undefined);
    const parsed = parseBackupFile(new Uint8Array(await file.arrayBuffer()), userId);
    if (!parsed.ok) return setError(parsed.error);
    const { added, updated } = await local.importPatients(parsed.backup.patients);
    setMessage(`Backup loaded: ${added} added, ${updated} updated.`);
  }

  const [exporting, setExporting] = useState(false);
  const [findingDuplicates, setFindingDuplicates] = useState(false);
  const myIds = useMemo(
    () => new Set((codes ?? []).filter((c) => c.ownerUserId === userId).map((c) => c.id)),
    [codes, userId],
  );
  const [exportMessage, setExportMessage] = useState<string>();
  const [query, setQuery] = useState("");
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
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-xl font-semibold">My Patients</h2>
            {rows.length > 0 && <span className="text-sm text-zinc-500 dark:text-zinc-400">{rows.length}</span>}
          </div>
          {rows.length > 0 && (
            // Icon + a tiny word each, the same size (like Find Similar on a patient's page).
            <div className="-me-1 flex items-center">
              {rows.length > 1 && (
                <button type="button" onClick={() => setFindingDuplicates(true)} className={iconWordBtn} {...guard("Find Duplicates", !local.ready)}>
                  <TwinsIcon size={16} />
                  <span className="text-[9px] leading-none whitespace-nowrap">Find Duplicates</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Export to Excel"
                title="Export to Excel"
                onClick={() => setExporting(true)}
                disabled={!local.ready}
                className={iconWordBtn}
              >
                <SpreadsheetIcon size={16} />
                <span className="text-[9px] leading-none whitespace-nowrap">Export</span>
              </button>
            </div>
          )}
        </div>
        {exportMessage && <p role="status" className="text-sm text-green-800 dark:text-green-300">{exportMessage}</p>}
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {local.syncOnHere ? (
            "Names and phones are synced, locked, to your other devices."
          ) : accountSync ? (
            <>
              Names are hidden on this device.{" "}
              <Link href={accountScreenRoute(APP_ROUTES.accountSync, APP_ROUTES.patients)} className="font-medium text-zinc-900 underline dark:text-zinc-100">
                Add this device in Account
              </Link>{" "}
              to show them.
            </>
          ) : (
            <>
              Names and phones stay only on this device. To see them on your other devices,{" "}
              <Link href={accountScreenRoute(APP_ROUTES.accountSync, APP_ROUTES.patients)} className="font-medium text-zinc-900 underline dark:text-zinc-100">
                turn on sync in Account Settings
              </Link>
              .
            </>
          )}
        </p>
        {local.unavailable && (
          <p role="alert" className="text-sm text-red-700">This browser won&apos;t store patient names (private window?).</p>
        )}
        {codes === null && error ? (
          // Offline and never saved on this device (quiet), or the server's error.
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{error}</p>
        ) : codes === null || !(local.ready || local.unavailable) ? (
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
              <ul className="flex flex-col">
                {shown.map((r) => (
                  <PatientRow key={r.patientId} row={r} saved={local.byId.get(r.patientId)} />
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {findingDuplicates && (
        <FindDuplicatesDialog
          settings={settings}
          local={local}
          myIds={myIds}
          onClose={() => {
            setFindingDuplicates(false);
            loadCodes(); // merged patients are gone
          }}
        />
      )}
      {exporting && (
        <ExportDialog
          settings={settings}
          userId={userId}
          names={local.byId}
          namesHidden={!local.syncOnHere && accountSync === true}
          onClose={() => setExporting(false)}
          onDone={(text) => {
            setExporting(false);
            setExportMessage(text);
          }}
        />
      )}

      {settings.backupFileOn && ( // hidden for now (config patients.backupFileOn)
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
      )}

    </div>
  );
}

/**
 * Export: warns first (the file holds names, phones and procedures together), then fetches
 * my patients' appointments, builds the Excel file here in the browser, and saves it.
 */
function ExportDialog({
  settings,
  userId,
  names,
  namesHidden,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  userId: string;
  names: Map<string, LocalPatient>;
  /** Sync is on, but this device has no key: the file would hold codes only. */
  namesHidden: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save() {
    setBusy(true);
    setError(undefined);
    // Offline (O1): the copy saved earlier (the file is made here, on the device).
    const result = await withOfflineCopy(userId, PATIENT_COPIES.visits, listMyPatientsWithVisits);
    if (!result.ok) {
      setBusy(false);
      return setError(result.error);
    }
    const now = new Date();
    const bytes = exportWorkbook(exportRows(result.data, names, now, settings.timeZone));
    const name = exportFileName(settings.exportFilePrefix, now, settings.timeZone);
    const saved = await saveFile(new File([bytes as BlobPart], name, { type: XLSX_MIME }));
    setBusy(false);
    if (saved === "cancelled") return;
    onDone(saved === "shared" ? "Export ready. Keep it private." : `Saved ${name}. Keep it private.`);
  }

  return (
    <Dialog title="Export My Patients" onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <div
          aria-hidden
          className="mx-auto flex size-12 items-center justify-center rounded-full border-2 border-red-600 text-2xl font-bold text-red-600 dark:border-red-500 dark:text-red-500"
        >
          !
        </div>
        <p role="note" className="text-center font-medium">
          This file has your patients&apos; names, phones and procedures. Keep it private, and don&apos;t send it to
          anyone.
        </p>
        {namesHidden && (
          <p className="text-center text-zinc-600 dark:text-zinc-400">
            Names are hidden on this device, so the file will have codes only. Add this device in Account Settings first to
            include names.
          </p>
        )}
        <FormError message={error} />
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="primary" disabled={busy} onClick={save}>Save file</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Dialog>
  );
}

/** One patient: the name (or "No name yet"), the code and the phone. Tap to open the patient. */
function PatientRow({ row, saved }: { row: Row; saved?: LocalPatient }) {
  return (
    <li aria-label={`Patient ${row.code}`} className="relative after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-zinc-300/70 last:after:hidden dark:after:bg-zinc-700">
      <Link href={patientRoute(row.code)} className="flex items-center gap-3 py-3 text-sm">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {saved?.name ? (
            <span className="truncate text-base font-medium">{saved.name}</span>
          ) : (
            <span className="text-base text-zinc-400 italic dark:text-zinc-500">No name yet</span>
          )}
          <span className="flex flex-wrap gap-x-3 text-zinc-600 dark:text-zinc-400">
            <span className="font-mono" dir="ltr">{row.code}</span>
            {saved?.phone && <span dir="ltr">{saved.phone}</span>}
          </span>
        </div>
        <span aria-hidden className="text-xl text-zinc-400 dark:text-zinc-500">›</span>
      </Link>
    </li>
  );
}
