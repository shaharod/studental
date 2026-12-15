/**
 * The patient backup file: the names and phones that live only on this device.
 *
 * It's an Excel file, so anyone can open and read it (doctors, not programmers):
 *   - sheet "Patients": Code, Name, Phone. LOCKED: read-only in Excel (cells can still be copied).
 *   - a very hidden sheet with the exact backup data (ids, dates) and a fingerprint.
 * Loading checks that nothing was changed: an edited file is refused, so a hand-edited
 * list can never mess up the patient list (the user's decision, 2026-12-11).
 * Older JSON backups still load.
 * The file contains private patient details: keep it somewhere only you can open.
 */
import { z } from "@/lib/zod";
import { buildXlsx, readXlsx } from "./xlsx";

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

/** "<prefix>-2026-12-11.xlsx", with the date in the app's time zone. */
export function backupFileName(prefix: string, now: Date, timeZone: string): string {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return `${prefix}-${date}.xlsx`;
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

// ---------------------------------------------------------------------------
// The Excel file
// ---------------------------------------------------------------------------

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const VISIBLE_SHEET = "Patients";
const DATA_SHEET = "studental-data";
const HEADER = ["Code", "Name", "Phone"];
/** Excel cells hold at most 32,767 characters; the data is split into pieces below that. */
const CHUNK = 30_000;
const CHANGED = "This file was changed after it was saved, so it can't be loaded. Use the backup file exactly as the app saved it.";
const NOT_BACKUP = "This file isn't a Studental patient backup, or it is damaged.";

/** The readable rows: header, then patients by name (no name last), then by code. */
export function patientRows(backup: Backup): string[][] {
  const sorted = [...backup.patients].sort(
    (a, b) => Number(!a.name) - Number(!b.name) || a.name.localeCompare(b.name) || a.code.localeCompare(b.code),
  );
  return [HEADER, ...sorted.map((p) => [p.code, p.name, p.phone])];
}

/** A short fingerprint of a text (FNV-1a). It detects changes; it is not a secret. */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (const ch of text) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

const rowsKey = (rows: string[][]) =>
  JSON.stringify(rows.map((r) => HEADER.map((_, i) => r[i] ?? "")));

/** Builds the Excel backup file. `lockPassword`: random, never kept, so nobody can unlock the sheet. */
export function backupWorkbook(backup: Backup, lockPassword: string): Uint8Array {
  const json = JSON.stringify(backup);
  const rows = patientRows(backup);
  const chunks: string[][] = [];
  for (let i = 0; i < json.length; i += CHUNK) chunks.push([json.slice(i, i + CHUNK)]);
  return buildXlsx([
    { name: VISIBLE_SHEET, rows, lockPassword, widths: [12, 32, 18], boldHeader: true },
    {
      name: DATA_SHEET,
      rows: [[APP_TAG, TYPE_TAG, String(BACKUP_FORMAT_VERSION)], [fingerprint(json + rowsKey(rows))], ...chunks],
      lockPassword,
      veryHidden: true,
    },
  ]);
}

/** Reads a backup file: the Excel file, or an older JSON one. Refuses edited files and other accounts' files. */
export function parseBackupFile(bytes: Uint8Array, userId: string): ParseResult {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK": .xlsx files are zips
  if (!isZip) return parseBackup(new TextDecoder().decode(bytes), userId);

  let sheets: Map<string, string[][]>;
  try {
    sheets = readXlsx(bytes);
  } catch {
    return { ok: false, error: NOT_BACKUP };
  }
  const data = sheets.get(DATA_SHEET);
  const visible = sheets.get(VISIBLE_SHEET);
  if (!data || !visible || data[0]?.[0] !== APP_TAG || data[0]?.[1] !== TYPE_TAG) return { ok: false, error: NOT_BACKUP };

  const json = data.slice(2).map((r) => r[0] ?? "").join("");
  const parsed = parseBackup(json, userId);
  if (!parsed.ok) return parsed.error.includes("different account") ? parsed : { ok: false, error: CHANGED };

  // Nothing may differ: the hidden data, its fingerprint, and what the "Patients" sheet shows.
  const expected = rowsKey(patientRows(parsed.backup));
  const shown = rowsKey(visible.filter((r) => r.some((c) => c !== "")));
  if (data[1]?.[0] !== fingerprint(json + expected) || shown !== expected) return { ok: false, error: CHANGED };
  return parsed;
}
