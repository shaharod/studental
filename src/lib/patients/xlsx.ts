/**
 * A tiny Excel (.xlsx) writer and reader, just enough for the patient backup file.
 *
 * An .xlsx file is a zip of a few XML text files. We write:
 *   - sheets of plain text cells (text, so Excel keeps phone numbers like "050…" as typed),
 *   - optionally LOCKED sheets (read-only in Excel; cells can still be selected and copied),
 *   - optionally "very hidden" sheets (Excel's menus can't show them),
 *   - optionally a frozen header row with filter buttons (for the Export file).
 * The reader understands our own files and the same files after Excel re-saves them.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export type SheetSpec = {
  name: string;
  rows: string[][];
  /** Read-only in Excel, locked with this password (we use a random one that's never kept). */
  lockPassword?: string;
  veryHidden?: boolean;
  /** Column widths in characters. */
  widths?: number[];
  /** Show the first row in bold. */
  boldHeader?: boolean;
  /** Keep the first row in view while scrolling. */
  freezeHeader?: boolean;
  /** Filter/sort buttons on the first row. */
  autoFilter?: boolean;
};

/** Range of all cells of a sheet, e.g. "A1:F12" (at least the first row). */
function usedRange(sheet: SheetSpec): string {
  const width = Math.max(1, ...sheet.rows.map((r) => r.length));
  return `A1:${colName(width - 1)}${Math.max(1, sheet.rows.length)}`;
}

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Characters XML can't hold at all (control characters) are dropped.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

/** Column letters: 0 -> A, 25 -> Z, 26 -> AA. */
function colName(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Excel's (old, short) sheet-password hash, as written in the file. */
export function legacyPasswordHash(password: string): string {
  let h = 0;
  for (let i = password.length - 1; i >= 0; i--) {
    h = ((h >> 14) & 1) | ((h << 1) & 0x7fff);
    h ^= password.charCodeAt(i);
  }
  h = ((h >> 14) & 1) | ((h << 1) & 0x7fff);
  h ^= password.length;
  h ^= 0xce4b;
  return h.toString(16).toUpperCase().padStart(4, "0");
}

function sheetXml(sheet: SheetSpec): string {
  const cols = sheet.widths?.length
    ? `<cols>${sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const rows = sheet.rows
    .map((row, r) => {
      const style = sheet.boldHeader && r === 0 ? ' s="1"' : "";
      const cells = row
        .map((v, c) => `<c r="${colName(c)}${r + 1}" t="inlineStr"${style}><is><t xml:space="preserve">${esc(v)}</t></is></c>`)
        .join("");
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join("");
  const views = sheet.freezeHeader
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : "";
  const filter = sheet.autoFilter ? `<autoFilter ref="${usedRange(sheet)}"/>` : "";
  const lock = sheet.lockPassword
    ? `<sheetProtection password="${legacyPasswordHash(sheet.lockPassword)}" sheet="1" objects="1" scenarios="1"/>`
    : "";
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `${views}${cols}<sheetData>${rows}</sheetData>${lock}${filter}</worksheet>`
  );
}

/**
 * Builds an .xlsx file from sheets of text. `lockStructure` (on unless turned off): sheets
 * can't be added, renamed, deleted or unhidden in Excel.
 */
export function buildXlsx(sheets: SheetSpec[], { lockStructure = true }: { lockStructure?: boolean } = {}): Uint8Array {
  // Excel keeps each sheet's filter range in a hidden name; it repairs files without one.
  const filterNames = sheets
    .map((s, i) =>
      s.autoFilter
        ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(s.name.replace(/'/g, "''"))}'!${usedRange(s).replace(/([A-Z]+)(\d+)/g, "$$$1$$$2")}</definedName>`
        : "",
    )
    .join("");
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets
          .map(
            (_, i) =>
              `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
          )
          .join("") +
        "</Types>",
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        `<Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook ${ns} xmlns:r="${rel}">` +
        // Lock the structure too: sheets can't be added, renamed, deleted or unhidden.
        (lockStructure ? '<workbookProtection lockStructure="1"/>' : "") +
        "<sheets>" +
        sheets
          .map(
            (s, i) =>
              `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.veryHidden ? ' state="veryHidden"' : ""} r:id="rId${i + 1}"/>`,
          )
          .join("") +
        "</sheets>" +
        (filterNames ? `<definedNames>${filterNames}</definedNames>` : "") +
        "</workbook>",
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets
          .map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
          .join("") +
        `<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/>` +
        "</Relationships>",
    ),
    // Style 0 = normal, style 1 = bold (for the header row).
    "xl/styles.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet ${ns}>` +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
        "</styleSheet>",
    ),
  };
  sheets.forEach((s, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(s));
  });
  return zipSync(files, { level: 6 });
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

function unescapeXml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[e] ?? "";
  });
}

/** All text inside <t> elements of a piece of XML, joined (handles Excel's rich text). */
function textOf(xml: string): string {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)].map((m) => unescapeXml(m[1] ?? "")).join("");
}

/** Column letters of a cell reference ("AB12" -> 27). */
function colIndex(ref: string): number {
  const letters = ref.match(/^[A-Z]+/)?.[0] ?? "A";
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

/**
 * Reads every sheet's cells as text: sheet name -> rows -> cells.
 * Throws if the file isn't a readable .xlsx.
 */
export function readXlsx(bytes: Uint8Array): Map<string, string[][]> {
  const files = unzipSync(bytes);
  const text = (path: string) => (files[path] ? strFromU8(files[path]) : null);

  const workbook = text("xl/workbook.xml");
  const rels = text("xl/_rels/workbook.xml.rels");
  if (!workbook || !rels) throw new Error("not an xlsx file");

  const shared = [...(text("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
  const targets = new Map(
    [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [
      m[0].match(/\bId="([^"]+)"/)?.[1] ?? "",
      m[0].match(/\bTarget="([^"]+)"/)?.[1] ?? "",
    ]),
  );

  const out = new Map<string, string[][]>();
  for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = unescapeXml(m[0].match(/\bname="([^"]*)"/)?.[1] ?? "");
    const id = m[0].match(/\br:id="([^"]+)"/)?.[1] ?? "";
    const target = (targets.get(id) ?? "").replace(/^\/?(xl\/)?/, "");
    const xml = text(`xl/${target}`) ?? "";
    const rows: string[][] = [];
    for (const row of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const r = Number(row[0].match(/\br="(\d+)"/)?.[1] ?? rows.length + 1) - 1;
      const cells: string[] = [];
      for (const c of (row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1];
        const body = c[2] ?? "";
        const col = colIndex(attrs.match(/\br="([A-Z]+\d+)"/)?.[1] ?? colName(cells.length));
        const type = attrs.match(/\bt="([^"]+)"/)?.[1];
        const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        const value =
          type === "s" ? (shared[Number(v)] ?? "") : type === "inlineStr" ? textOf(body) : unescapeXml(v ?? "");
        cells[col] = value;
      }
      rows[r] = Array.from(cells, (x) => x ?? "");
    }
    out.set(name, Array.from(rows, (x) => x ?? []));
  }
  return out;
}
