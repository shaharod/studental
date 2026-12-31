"use client";
/**
 * My patients: each code the server knows (mine only), with the name and phone
 * kept on THIS device: search, filter, ⋯ (Export, Find Duplicates), +, and a card per patient (redesign 2).
 * Export: a readable Excel copy of the list and the appointments (stage B4).
 * Plus the backup file (hidden for now): save it somewhere safe, load it on a new phone.
 * A phone browser (not the installed app) shows codes only: adding and comparing patients need the app.
 * Names sync, locked, between my added devices (Revision 4); a device not added yet shows codes only.
 */
import { useRef, useState, type ReactNode } from "react";
import { NamesInApp, NamesInAppDialog } from "@/components/devices/names-in-app";
import { Button, Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { IconButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FitLine } from "@/components/ui/fit-line";
import { Icon, TabPatientsIcon, type IconName } from "@/components/ui/icons";
import { MenuButton, MenuItem } from "@/components/ui/menu";
import { exportFileName, exportRows, exportWorkbook } from "@/lib/patients/export";
import { backupFileName, backupWorkbook, makeBackup, parseBackupFile, XLSX_MIME, type LocalPatient } from "@/lib/patients/backup";
import { inFilter, matchesSearch, PATIENT_FILTERS, sortPatients, type ListPatient, type PatientFilter } from "@/lib/patients/list";
import type { CalendarSettings } from "@/lib/calendar/types";
import { listMyPatientsWithVisits } from "@/server/patients/patient-actions";
import { saveFile } from "./save-file";
import { AddCodeDialog, AddPatientDialog } from "./add-patient-dialog";
import { FindDuplicatesDialog } from "./duplicates";
import { useMyPatients } from "./my-patients";
import { PATIENT_COPIES } from "./offline-keys";
import { PatientCard } from "./patient-card";
import { useNeedsInternet } from "@/components/offline/needs-internet";
import { withOfflineCopy } from "@/lib/offline/copy";
import { useT } from "@/lib/i18n/client";

const FILTER_ICON: Record<PatientFilter, IconName> = { all: "list", coming: "calendarClock", noName: "personUnknown", noPhone: "phoneOff" };

export function PatientsManager({
  banner,
}: {
  /** Shown between the title and the list (this device needs approval). */
  banner?: ReactNode;
}) {
  const t = useT();
  const P = t.patients;
  // My patients, as the server knows them: the same list on every device. (Names this device
  // has for patients the server no longer shows me, e.g. from before joining my partner, aren't
  // listed: they can't sync. They stay in the backup file.)
  const { settings, userId, local, codes, myIds, visits, visitsAt, error: loadError, reload } = useMyPatients();
  const { guard } = useNeedsInternet();
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);

  async function exportBackup() {
    setError(undefined);
    const now = new Date();
    // The sheet is locked with a random password that is never kept: nobody can unlock it.
    const lock = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    const bytes = backupWorkbook(makeBackup(userId, local.patients, now), lock);
    const name = backupFileName(settings.backupFilePrefix, now, settings.timeZone);
    const saved = await saveFile(new File([bytes as BlobPart], name, { type: XLSX_MIME }));
    if (saved === "shared") setMessage(P.backup.ready);
    if (saved === "downloaded") setMessage(P.backup.saved(name));
  }

  async function importBackup(file: File) {
    setError(undefined);
    setMessage(undefined);
    const parsed = parseBackupFile(new Uint8Array(await file.arrayBuffer()), userId, P.backup);
    if (!parsed.ok) return setError(parsed.error);
    const { added, updated } = await local.importPatients(parsed.backup.patients);
    setMessage(P.backup.loaded(added, updated));
  }

  const [exporting, setExporting] = useState(false);
  const [findingDuplicates, setFindingDuplicates] = useState(false);
  const [adding, setAdding] = useState(false);
  const [exportMessage, setExportMessage] = useState<string>();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PatientFilter>("all");
  const patients: ListPatient[] = sortPatients(
    (codes ?? []).map((c) => {
      const saved = local.byId.get(c.id);
      return { patientId: c.id, code: c.code, name: saved?.name ?? "", phone: saved?.phone ?? "", visits: visits?.get(c.id) ?? null };
    }),
  );
  const shown = patients.filter((p) => inFilter(p, filter) && matchesSearch(p, query));
  const loading = codes === null || !(local.ready || local.unavailable);
  const some = patients.length > 0;
  // Codes only: "No Name Yet" and "No Phone Yet" would be everyone.
  const filters = local.codesOnly ? PATIENT_FILTERS.filter((f) => f !== "noName" && f !== "noPhone") : PATIENT_FILTERS;

  return (
    // data-names-synced: for the tests (names sync silently; the screen doesn't say so).
    <div data-names-synced={local.syncOnHere || undefined} className="sd-column mx-auto flex w-full max-w-2xl flex-col gap-4 lg:max-w-none">
      <section className="flex flex-col gap-3 lg:gap-3.5">
        <FitLine className="hidden text-large-title text-ink lg:block">{P.title}</FitLine>
        {/* Search, filter and ⋯ need patients; + is always there. */}
        <div className="flex items-center justify-end gap-2">
          {(some || loading) && (
            <>
              <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-fill px-3 text-ink-2 outline-accent focus-within:outline-2 lg:rounded-xl">
                <Icon name="search" size={17} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={P.list.search}
                  aria-label={P.list.searchLabel}
                  className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-2 lg:text-subhead"
                />
              </label>
              <MenuButton label={P.list.filter} icon="filter" iconWeight={2.2} width="w-62.5" disabled={!some}>
                {(close) =>
                  filters.map((f) => (
                    <MenuItem
                      key={f}
                      icon={FILTER_ICON[f]}
                      label={P.list.filters[f]}
                      checked={f === filter}
                      onClick={() => {
                        setFilter(f);
                        close();
                      }}
                    />
                  ))
                }
              </MenuButton>
              <MenuButton label={P.list.more} icon="more" disabled={!some}>
                {(close) => (
                  <>
                    <MenuItem
                      round
                      icon="download"
                      label={P.list.exportExcel}
                      detail={P.list.exportHint}
                      disabled={!local.ready}
                      onClick={() => {
                        close();
                        setExporting(true);
                      }}
                    />
                    {patients.length > 1 && !local.namesOff && (
                      <MenuItem
                        round
                        icon="twoPeople"
                        label={P.list.findDuplicates}
                        detail={P.list.duplicatesHint}
                        {...guard(P.list.findDuplicates, !local.ready)}
                        onClick={() => {
                          close();
                          setFindingDuplicates(true);
                        }}
                      />
                    )}
                  </>
                )}
              </MenuButton>
            </>
          )}
          <IconButton label={P.list.add} tone="soft" aria-expanded={adding} onClick={() => setAdding(true)} {...guard(P.list.add, codes === null || !local.ready)}>
            <Icon name="plus" weight={2.2} />
          </IconButton>
        </div>
        {banner}
        {exportMessage && <p role="status" className="px-1 text-subhead text-ink-2">{exportMessage}</p>}
        {local.unavailable && (
          <p role="alert" className="px-1 text-subhead text-danger">{P.list.noStorage}</p>
        )}
        {codes === null && loadError ? (
          // Offline and never saved on this device (quiet), or the server's error.
          <p className="px-1 text-subhead text-ink-2">{loadError}</p>
        ) : loading ? (
          <p className="px-1 text-subhead text-ink-2">{t.common.loading}</p>
        ) : !some ? (
          <Card>
            <EmptyState
              icon={<TabPatientsIcon />}
              title={P.list.emptyTitle}
              text={P.list.emptyText}
            />
          </Card>
        ) : shown.length === 0 ? (
          <Card>
            <EmptyState icon={<TabPatientsIcon />} title={P.list.noMatches} />
          </Card>
        ) : (
          <ul className="flex flex-col gap-2">
            {shown.map((p) => (
              <PatientCard key={p.patientId} patient={p} codesOnly={local.codesOnly} now={visitsAt} timeZone={settings.timeZone} />
            ))}
          </ul>
        )}
      </section>

      {findingDuplicates && local.codesOnly && !local.namesOff && <NamesInAppDialog title={P.duplicates.title} onClose={() => setFindingDuplicates(false)} />}
      {findingDuplicates && !local.codesOnly && (
        <FindDuplicatesDialog
          settings={settings}
          local={local}
          myIds={myIds}
          onClose={() => {
            setFindingDuplicates(false);
            reload(); // merged patients are gone
          }}
        />
      )}
      {adding && local.namesOff && <AddCodeDialog onAdded={reload} onClose={() => setAdding(false)} />}
      {adding && local.codesOnly && !local.namesOff && <NamesInAppDialog title={P.add.title} onClose={() => setAdding(false)} />}
      {adding && !local.codesOnly && (
        <AddPatientDialog local={local} myIds={myIds} lookAlike={settings.lookAlike} onAdded={reload} onClose={() => setAdding(false)} />
      )}
      {exporting && (
        <ExportDialog
          settings={settings}
          userId={userId}
          names={local.byId}
          namesHidden={local.locked}
          codesOnly={local.codesOnly && !local.namesOff}
          onClose={() => setExporting(false)}
          onDone={(text) => {
            setExporting(false);
            setExportMessage(text);
          }}
        />
      )}

      {settings.backupFileOn && ( // hidden for now (config patients.backupFileOn)
      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-section text-ink">{P.backup.title}</h2>
        <p className="px-1 text-subhead text-ink-2">
          {local.syncOnHere ? P.backup.synced : P.backup.notSynced}
          {P.backup.readOnly}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="filled" onClick={exportBackup} disabled={!local.ready}>{P.backup.save}</Button>
          <Button variant="tinted" onClick={() => fileInput.current?.click()} disabled={!local.ready}>{P.backup.load}</Button>
          <input
            suppressHydrationWarning // Chrome on iPhone adds its own attribute here (see ui/form.tsx)
            ref={fileInput}
            type="file"
            accept={`.xlsx,${XLSX_MIME},.json,application/json`}
            className="hidden"
            aria-label={P.backup.file}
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
  codesOnly,
  onClose,
  onDone,
}: {
  settings: CalendarSettings;
  userId: string;
  names: Map<string, LocalPatient>;
  /** This device isn't added yet: the file would hold codes only. */
  namesHidden: boolean;
  /** A phone browser: the file holds codes only, and names are in the installed app. */
  codesOnly: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const t = useT();
  const E = t.patients.exportFile;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save() {
    setBusy(true);
    setError(undefined);
    // Offline (O1): the copy saved earlier (the file is made here, on the device).
    const result = await withOfflineCopy(userId, PATIENT_COPIES.visits, listMyPatientsWithVisits);
    if (!result.ok) {
      setBusy(false);
      return setError(result.offline ? t.offline.notSavedOffline : result.error);
    }
    const now = new Date();
    const bytes = exportWorkbook(exportRows(result.data, names, now, settings.timeZone, E.sheet, t.calendar.duration, settings.namesOn), E.sheet, settings.namesOn);
    const name = exportFileName(settings.exportFilePrefix, now, settings.timeZone);
    const saved = await saveFile(new File([bytes as BlobPart], name, { type: XLSX_MIME }));
    setBusy(false);
    if (saved === "cancelled") return;
    onDone(saved === "shared" ? E.ready : E.saved(name));
  }

  return (
    <Dialog title={E.title} onClose={onClose}>
      <div className="flex flex-col gap-4 text-subhead text-ink">
        {!codesOnly && (
          <>
            <div
              aria-hidden
              className="mx-auto flex size-12 items-center justify-center rounded-full border-2 border-danger text-2xl font-bold text-danger"
            >
              !
            </div>
            <p role="note" className="text-center font-medium">
              {E.warning}
            </p>
          </>
        )}
        <NamesInApp className="text-center" />
        {namesHidden && (
          <p className="text-center text-ink-2">
            {E.codesOnly}
          </p>
        )}
        <FormError message={error} />
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="filled" disabled={busy} onClick={save}>{E.save}</Button>
          <Button variant="tinted" onClick={onClose}>{t.common.cancel}</Button>
        </div>
      </div>
    </Dialog>
  );
}
