/**
 * Postgres sends time ranges as text, e.g. ["2026-12-10 07:00:00+00","2026-12-10 09:00:00+00").
 * This reads one into two ISO times. Returns null for anything unexpected.
 */
export function parseTstzRange(text: string): { start: string; end: string } | null {
  const m = text.match(/^[[(]"?([^",]+)"?,"?([^",]+)"?[\])]$/);
  if (!m) return null;
  const start = toIso(m[1]);
  const end = toIso(m[2]);
  return start && end ? { start, end } : null;
}

function toIso(pg: string): string | null {
  let s = pg.trim().replace(" ", "T");
  if (/[+-]\d\d$/.test(s)) s += ":00"; // "+00" -> "+00:00"
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
