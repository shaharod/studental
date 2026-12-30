"use client";
/**
 * My patients, once for the whole tab (redesign 2): on computers the list and a patient's page show next
 * to each other, and both need the names. They must share ONE useLocalPatients: two of them would open the
 * names store twice and run two syncs that disturb each other. So `patients/layout.tsx` puts this provider
 * around both, and they read it with useMyPatients().
 *
 * Also here: the codes and the visits the list shows (codes and times only, from the server through the
 * device copy). `reload()` after anything that changes them (a patient added, deleted or merged, an
 * appointment cancelled); the layout stays while moving between patients, so nothing reloads by itself.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useConnection } from "@/components/offline/connection";
import type { CalendarSettings, PatientCode } from "@/lib/calendar/types";
import { useT } from "@/lib/i18n/client";
import { withOfflineCopy } from "@/lib/offline/copy";
import { summarizeVisits, type VisitSummary } from "@/lib/patients/list";
import { listPatientCodes } from "@/server/calendar/actions";
import { listMyPatientsWithVisits } from "@/server/patients/patient-actions";
import { PATIENT_COPIES } from "./offline-keys";
import { useLocalPatients, type LocalPatients } from "./use-local-patients";

type MyPatients = {
  settings: CalendarSettings;
  userId: string;
  /** Names and phones on this device, and their sync. */
  local: LocalPatients;
  /** My patients' codes, newest first; null = not loaded yet (or `error`). */
  codes: PatientCode[] | null;
  myIds: Set<string>;
  /** Each patient's coming and last visit; null = not known (loading, or it failed: the list works without). */
  visits: Map<string, VisitSummary> | null;
  /** When the visits were loaded (ISO): "Today" and "coming" are said for this moment. */
  visitsAt: string;
  error: string | undefined;
  reload: () => void;
};

const Context = createContext<MyPatients | null>(null);

export function useMyPatients(): MyPatients {
  const value = useContext(Context);
  if (!value) throw new Error("useMyPatients needs MyPatientsProvider (patients/layout.tsx)");
  return value;
}

export function MyPatientsProvider({ settings, userId, children }: { settings: CalendarSettings; userId: string; children: ReactNode }) {
  const t = useT();
  const local = useLocalPatients(settings, userId);
  const { reportCopy } = useConnection();
  const [codes, setCodes] = useState<PatientCode[] | null>(null);
  const [visits, setVisits] = useState<{ byId: Map<string, VisitSummary>; at: string } | null>(null);
  const [error, setError] = useState<string>();

  /** Only the newest load may write. */
  const seq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    // Through the device copy (O1): offline, the list saved earlier shows.
    const [c, v] = await Promise.all([
      withOfflineCopy(userId, PATIENT_COPIES.codes, listPatientCodes),
      withOfflineCopy(userId, PATIENT_COPIES.visits, listMyPatientsWithVisits),
    ]);
    if (mine !== seq.current) return;
    if (c.ok) {
      setError(undefined);
      setCodes(c.data.filter((p) => p.ownerUserId === userId));
      if (c.savedAt !== null) reportCopy(c.savedAt);
    } else setError(c.offline ? t.offline.notSavedOffline : c.error);
    if (v.ok) {
      const at = new Date().toISOString();
      setVisits({ byId: new Map(v.data.map((p) => [p.id, summarizeVisits(p.visits, at)])), at });
    }
  }, [userId, reportCopy, t]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it sets state only after the answer
    void load();
    const newest = seq;
    return () => {
      newest.current++; // gone: an answer still on its way writes nothing
    };
  }, [load]);

  const myIds = useMemo(() => new Set((codes ?? []).map((c) => c.id)), [codes]);
  const reload = useCallback(() => void load(), [load]);
  return (
    <Context.Provider
      value={{ settings, userId, local, codes, myIds, visits: visits?.byId ?? null, visitsAt: visits?.at ?? "", error, reload }}
    >
      {children}
    </Context.Provider>
  );
}
