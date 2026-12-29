"use client";
/**
 * My patients: each code the server knows (mine only), with the name and phone
 * kept on THIS device. Export: a readable Excel copy of the list and the appointments (stage B4).
 * Plus the backup file (hidden for now): save it somewhere safe, load it on a new phone.
 * Names sync, locked, between my added devices (Revision 4); a device not added yet shows codes only.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { AddPersonIcon, ChevronRightIcon, SpreadsheetIcon, TabPatientsIcon, TwinsIcon } from "@/components/ui/icons";
import { PageTitle } from "@/components/ui/page-title";
import { patientRoute } from "@/lib/app-routes";
import { exportFileName, exportRows, exportWorkbook } from "@/lib/patients/export";
import { backupFileName, backupWorkbook, makeBackup, parseBackupFile, XLSX_MIME } from "@/lib/patients/backup";
import type { CalendarSettings, PatientCode } from "@/lib/calendar/types";
import { listPatientCodes } from "@/server/calendar/actions";
import { listMyPatientsWithVisits } from "@/server/patients/patient-actions";
import { saveFile } from "./save-file";
import { AddPatientDialog } from "./add-patient-dialog";
import { FindDuplicatesDialog } from "./duplicates";
import { useLocalPatients } from "./use-local-patients";
import { PATIENT_COPIES } from "./offline-keys";
import { useConnection } from "@/components/offline/connection";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { withOfflineCopy } from "@/lib/offline/copy";
import type { CopyResult } from "@/lib/offline/types";
import { NOT_SAVED_OFFLINE } from "@/lib/form-messages";
import type { LocalPatient } from "@/lib/patients/backup";

type Row = { patientId: string; code: string };

export function PatientsManager({
  settings,
  userId,
  banner,
}: {
  settings: CalendarSettings;
  userId: string;
  /** Shown between the title and the list (this device needs approval). */
  banner?: ReactNode;
}) {
  const local = useLocalPatients(settings, userId);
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
  const [adding, setAdding] = useState(false);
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
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="-mb-3">
          <PageTitle
            title="My Patients"
            actions={
              codes !== null && (
                // Add is always there (also with no patients yet); Export needs patients.
                <>
                  {rows.length > 0 && (
                    <IconButton label="Export to Excel" onClick={() => setExporting(true)} disabled={!local.ready}>
                      <SpreadsheetIcon />
                    </IconButton>
                  )}
                  <IconButton label="Add Patient" tone="filled" onClick={() => setAdding(true)} {...guard("Add Patient", !local.ready)}>
                    <AddPersonIcon />
                  </IconButton>
                </>
              )
            }
          />
        </div>
        {banner}
        {exportMessage && <p role="status" className="px-1 text-subhead text-ink-2">{exportMessage}</p>}
        {local.unavailable && (
          <p role="alert" className="px-1 text-subhead text-danger">This browser won&apos;t store patient names (private window?).</p>
        )}
        {codes === null && error ? (
          // Offline and never saved on this device (quiet), or the server's error.
          <p className="px-1 text-subhead text-ink-2">{error}</p>
        ) : codes === null || !(local.ready || local.unavailable) ? (
          <p className="px-1 text-subhead text-ink-2">Loading…</p>
        ) : rows.length === 0 ? (
          <Card>
            <EmptyState
              icon={<TabPatientsIcon />}
              title="No Patients Yet"
              text="Add one with the button above, or book one on the calendar."
            />
          </Card>
        ) : (
          <>
            {/* White, not .sd-input's grey: it sits on the grey page, not in a card. */}
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone or code"
              aria-label="Search patients"
              className="w-full rounded-field border border-transparent bg-surface px-3 py-2.5 text-body text-ink outline-none placeholder:text-ink-3 focus:border-accent"
            />
            <div className="flex min-h-11 items-center justify-between gap-3 px-1">
              <span className="text-subhead text-ink-2">{rows.length === 1 ? "1 patient" : `${rows.length} patients`}</span>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => setFindingDuplicates(true)}
                  className="sd-press inline-flex min-h-11 items-center gap-1.5 text-subhead text-accent disabled:opacity-50"
                  {...guard("Find Duplicates", !local.ready)}
                >
                  <TwinsIcon size={18} />
                  Find Duplicates
                </button>
              )}
            </div>
            <Card className="-mt-2">
              {shown.length === 0 ? (
                <EmptyState icon={<TabPatientsIcon />} title="No Patient Matches" />
              ) : (
                <ul className="flex flex-col">
                  {shown.map((r) => (
                    <PatientRow key={r.patientId} row={r} saved={local.byId.get(r.patientId)} />
                  ))}
                </ul>
              )}
            </Card>
          </>
        )}
        {local.syncOnHere && (
          <p className="px-4 text-footnote text-ink-2">Names and phones are synced, locked, to your other devices.</p>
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
      {adding && (
        <AddPatientDialog local={local} myIds={myIds} lookAlike={settings.lookAlike} onClose={() => setAdding(false)} />
      )}
      {exporting && (
        <ExportDialog
          settings={settings}
          userId={userId}
          names={local.byId}
          namesHidden={local.locked}
          onClose={() => setExporting(false)}
          onDone={(text) => {
            setExporting(false);
            setExportMessage(text);
          }}
        />
      )}

      {settings.backupFileOn && ( // hidden for now (config patients.backupFileOn)
      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-section text-ink">Backup</h2>
        <p className="px-1 text-subhead text-ink-2">
          {local.syncOnHere
            ? "Keep a backup file too, in case you lose all your devices. Save one regularly (Files, iCloud Drive, Google Drive). "
            : "The names exist only on this device. Save a backup file regularly (Files, iCloud Drive, Google Drive), and load it on a new device. "}
          It&apos;s an Excel file you can open and read, but not change: a changed
          file can&apos;t be loaded. To work with the list, copy it into a new file.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="filled" onClick={exportBackup} disabled={!local.ready}>Save backup file</Button>
          <Button variant="tinted" onClick={() => fileInput.current?.click()} disabled={!local.ready}>Load backup file</Button>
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
        {message && <p role="status" className="px-1 text-subhead text-ink-2">{message}</p>}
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
  /** This device isn't added yet: the file would hold codes only. */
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
      <div className="flex flex-col gap-4 text-subhead text-ink">
        <div
          aria-hidden
          className="mx-auto flex size-12 items-center justify-center rounded-full border-2 border-danger text-2xl font-bold text-danger"
        >
          !
        </div>
        <p role="note" className="text-center font-medium">
          This file has your patients&apos; names, phones and procedures. Keep it private, and don&apos;t send it to
          anyone.
        </p>
        {namesHidden && (
          <p className="text-center text-ink-2">
            Names are locked on this device, so the file will have codes only. Add This Device first to include names.
          </p>
        )}
        <FormError message={error} />
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="filled" disabled={busy} onClick={save}>Save file</Button>
          <Button variant="tinted" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Dialog>
  );
}

/** One patient: the name (or "No name yet"), the code and the phone. Tap to open the patient. */
function PatientRow({ row, saved }: { row: Row; saved?: LocalPatient }) {
  return (
    <li aria-label={`Patient ${row.code}`} className="relative after:absolute after:start-4 after:end-0 after:bottom-0 after:h-[0.5px] after:bg-separator last:after:hidden">
      <Link href={patientRoute(row.code)} className="flex items-center gap-3 px-4 py-3 active:bg-fill">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {saved?.name ? (
            <span className="truncate text-headline text-ink">{saved.name}</span>
          ) : (
            <span className="text-headline font-normal text-ink-3">No name yet</span>
          )}
          <span className="flex flex-wrap items-baseline gap-x-3 text-subhead text-ink-2">
            <span className="font-mono" dir="ltr">{row.code}</span>
            {saved?.phone && <span className="tabular-nums" dir="ltr">{saved.phone}</span>}
          </span>
        </span>
        <span aria-hidden className="sd-flip-rtl text-ink-3">
          <ChevronRightIcon size={16} />
        </span>
      </Link>
    </li>
  );
}
