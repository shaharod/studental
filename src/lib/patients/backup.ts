/**
 * The patient backup file: the names and phones that live only on this device.
 *
 * The file is plain JSON so it can be kept anywhere (Files, iCloud, Drive).
 * It contains private patient details: keep it somewhere only you can open.
 */
import { z } from "zod";

/** One patient as stored on the device. The server only ever knows `patientId` and `code`. */
export type LocalPatient = {
  patientId: string;
  code: string;
  name: string;
  phone: string;
  /** Milliseconds since 1970; the newer copy wins when merging. */
  updatedAt: number;
};

/** Bump when the file layout changes (and teach parseBackup the old layout). */
export const BACKUP_FORMAT_VERSION = 1;
const APP_TAG = "studental";
const TYPE_TAG = "patients-backup";

const patientSchema = z.object({
  patientId: z.uuid(),
  code: z.string().min(1).max(40),
  name: z.string().max(200),
  phone: z.string().max(40),
  updatedAt: z.number().int().nonnegative(),
});

const backupSchema = z.object({
  app: z.literal(APP_TAG),
  type: z.literal(TYPE_TAG),
  version: z.literal(BACKUP_FORMAT_VERSION),
  userId: z.uuid(),
  exportedAt: z.string(),
  patients: z.array(patientSchema),
});

export type Backup = z.infer<typeof backupSchema>;

export function makeBackup(userId: string, patients: LocalPatient[], now: Date): Backup {
  return {
    app: APP_TAG,
    type: TYPE_TAG,
    version: BACKUP_FORMAT_VERSION,
    userId,
    exportedAt: now.toISOString(),
    patients: [...patients].sort((a, b) => a.code.localeCompare(b.code)),
  };
}

export function backupFileName(prefix: string, now: Date): string {
  return `${prefix}-${now.toISOString().slice(0, 10)}.json`;
}

export type ParseResult = { ok: true; backup: Backup } | { ok: false; error: string };

/** Reads a backup file's text. Refuses files from other apps or other accounts. */
export function parseBackup(text: string, userId: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file isn't a Studental backup (it can't be read)." };
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: "This file isn't a Studental patient backup, or it is damaged." };
  if (parsed.data.userId !== userId) {
    return { ok: false, error: "This backup belongs to a different account." };
  }
  return { ok: true, backup: parsed.data };
}

/** Joins the device's list with a backup. For the same patient the newer entry wins. */
export function mergePatients(current: LocalPatient[], incoming: LocalPatient[]) {
  const byId = new Map(current.map((p) => [p.patientId, p]));
  let added = 0;
  let updated = 0;
  for (const p of incoming) {
    const existing = byId.get(p.patientId);
    if (!existing) {
      byId.set(p.patientId, p);
      added++;
    } else if (p.updatedAt > existing.updatedAt) {
      byId.set(p.patientId, p);
      updated++;
    }
  }
  return { patients: [...byId.values()], added, updated };
}
