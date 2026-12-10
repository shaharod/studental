"use client";
/**
 * React hook for the patient list stored on THIS device (see lib/patients/local-store.ts).
 * Names and phones are read and written here only; they are never sent to the server.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mergePatients, type LocalPatient } from "@/lib/patients/backup";
import { openPatientStore, type PatientStore } from "@/lib/patients/local-store";

export function useLocalPatients(dbName: string, userId: string) {
  const store = useRef<PatientStore | null>(null);
  const [patients, setPatients] = useState<LocalPatient[]>([]);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    openPatientStore(dbName, userId)
      .then(async (s) => {
        if (cancelled) return s.close();
        store.current = s;
        setPatients(await s.all());
        setReady(true);
      })
      .catch(() => !cancelled && setUnavailable(true)); // e.g. a private browsing window
    return () => {
      cancelled = true;
      store.current?.close();
      store.current = null;
    };
  }, [dbName, userId]);

  const refresh = useCallback(async () => {
    if (store.current) setPatients(await store.current.all());
  }, []);

  const save = useCallback(
    async (p: Omit<LocalPatient, "updatedAt">) => {
      await store.current?.put({ ...p, name: p.name.trim(), phone: p.phone.trim(), updatedAt: Date.now() });
      await refresh();
    },
    [refresh],
  );

  const remove = useCallback(
    async (patientId: string) => {
      await store.current?.remove(patientId);
      await refresh();
    },
    [refresh],
  );

  /** Adds a backup's patients; for the same patient, the newer entry wins. */
  const importPatients = useCallback(
    async (incoming: LocalPatient[]) => {
      const current = (await store.current?.all()) ?? [];
      const result = mergePatients(current, incoming);
      await store.current?.putMany(result.patients);
      await refresh();
      return { added: result.added, updated: result.updated };
    },
    [refresh],
  );

  /** patientId -> name, for showing names on the calendar. */
  const names = useMemo(() => new Map(patients.filter((p) => p.name).map((p) => [p.patientId, p.name])), [patients]);
  const byId = useMemo(() => new Map(patients.map((p) => [p.patientId, p])), [patients]);

  return { patients, names, byId, ready, unavailable, save, remove, importPatients };
}

export type LocalPatients = ReturnType<typeof useLocalPatients>;
