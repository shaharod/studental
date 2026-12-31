"use client";
/**
 * Account Settings → Download My Data (L3): a row with the download icon. The server sends what it
 * keeps; this device adds the patient names and phones it has; the browser saves one .json file.
 */
import { useState } from "react";
import { useDeviceKey } from "@/components/devices/device-key";
import { saveFile } from "@/components/patients/save-file";
import { CardRow } from "@/components/ui/card";
import { DownloadIcon } from "@/components/ui/icons";
import { myDataFileName, withLocalNames, type LocalName } from "@/lib/legal/my-data";
import { openPatientStore, wipeDue } from "@/lib/patients/local-store";
import { useT } from "@/lib/i18n/client";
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
  const t = useT();
  const { phoneBrowser, namesOn } = useDeviceKey();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const download = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const result = await getMyDataExport();
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
      return;
    }
    const now = new Date();
    const data = withLocalNames(result.data, phoneBrowser || !namesOn ? [] : await localNames(patientsDbName, userId), now, namesOn);
    const file = new File([JSON.stringify(data, null, 2)], myDataFileName(filePrefix, now, timeZone), { type: "application/json" });
    await saveFile(file, { downloadOnComputers: true });
    setBusy(false);
  };
  return (
    <CardRow
      icon={<DownloadIcon />}
      tile="grey"
      label={t.settings.rows.downloadMyData}
      detail={error && <span role="alert" className="whitespace-normal text-danger">{error}</span>}
      value={busy ? "…" : undefined}
      onClick={() => void download()}
    />
  );
}
