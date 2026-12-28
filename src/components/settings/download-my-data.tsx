"use client";
/**
 * Account Settings → Download My Data (L3): a row with the download icon. The server sends what it
 * keeps; this device adds the patient names and phones it has; the browser saves one .json file.
 */
import { useState } from "react";
import { saveFile } from "@/components/patients/save-file";
import { DownloadIcon } from "@/components/ui/icons";
import { myDataFileName, withLocalNames, type LocalName } from "@/lib/legal/my-data";
import { openPatientStore, wipeDue } from "@/lib/patients/local-store";
import { getMyDataExport } from "@/server/auth/account-actions";

type Props = { userId: string; patientsDbName: string; filePrefix: string; timeZone: string };

async function localNames(dbName: string, userId: string): Promise<LocalName[]> {
  if (wipeDue(dbName, userId)) return []; // this device was removed: its names are being wiped
  try {
    const store = await openPatientStore(dbName, userId);
    try {
      return (await store.all()).map((p) => ({ code: p.code, name: p.name, phone: p.phone }));
    } finally {
      store.close();
    }
  } catch {
    return []; // no names on this device (or no storage): codes only
  }
}

export function DownloadMyData({ userId, patientsDbName, filePrefix, timeZone }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const download = async () => {
    setBusy(true);
    setError(undefined);
    const result = await getMyDataExport();
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
      return;
    }
    const now = new Date();
    const data = withLocalNames(result.data, await localNames(patientsDbName, userId), now);
    const file = new File([JSON.stringify(data, null, 2)], myDataFileName(filePrefix, now, timeZone), { type: "application/json" });
    await saveFile(file, { downloadOnComputers: true });
    setBusy(false);
  };
  return (
    <li>
      <button
        type="button"
        onClick={download}
        disabled={busy}
        aria-label="Download My Data"
        title="Download My Data"
        className="flex w-full items-center gap-3 py-3 text-start hover:bg-zinc-50 disabled:opacity-50 dark:hover:bg-zinc-900"
      >
        <span className="flex-1 text-sm font-medium">Download My Data</span>
        <span aria-hidden className="text-zinc-500 dark:text-zinc-400"><DownloadIcon /></span>
      </button>
      {error && <p role="alert" className="pb-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
    </li>
  );
}
