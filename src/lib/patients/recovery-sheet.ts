/**
 * Stage E2: the recovery sheet, a one-page PDF made ON THE DEVICE (the key never goes to the server).
 * It holds my login email, my recovery key, and the steps to add a new device, so the key can be kept
 * somewhere safe (a password manager, a private iCloud/Google Drive folder, or on paper).
 *
 * The PDF is written by hand (a small, plain PDF: text only, the printer fonts every PDF reader has),
 * so the app needs no PDF library. Those fonts know only Western letters: anything else becomes "?".
 */
import { DateTime } from "luxon";

export type RecoverySheetInput = {
  appName: string;
  email: string;
  recoveryKey: string;
  /** The app's address, e.g. "https://studental.vercel.app". */
  appUrl: string;
  /** When the sheet is made. */
  now: Date;
  timeZone: string;
};

/** "<prefix> 2026-12-13.pdf", with the date in the app's time zone. */
export function recoverySheetFileName(prefix: string, now: Date, timeZone: string): string {
  return `${prefix} ${DateTime.fromJSDate(now, { zone: timeZone }).toFormat("yyyy-MM-dd")}.pdf`;
}

// A4 in PDF points (1/72 inch), with 50-point margins.
const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 50;
const TEXT_W = PAGE_W - 2 * MARGIN;

type Font = "regular" | "bold" | "mono";
const FONT_REF: Record<Font, string> = { regular: "/F1", bold: "/F2", mono: "/F3" };
/** Average letter width as a share of the font size, a little generous so wrapped lines never run over. */
const AVG_WIDTH: Record<Font, number> = { regular: 0.52, bold: 0.56, mono: 0.6 };

type Line = { text: string; font: Font; size: number; gapBefore: number };

/** Splits a paragraph into lines that fit the page width. */
export function wrapText(text: string, font: Font, size: number, width = TEXT_W): string[] {
  const maxChars = Math.max(1, Math.floor(width / (size * AVG_WIDTH[font])));
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= maxChars || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Text the way PDF wants it: only Latin-1 letters, with \ ( ) escaped. */
function pdfString(text: string): string {
  const latin1 = Array.from(text, (ch) => (ch.charCodeAt(0) <= 0xff && ch.length === 1 ? ch : "?")).join("");
  return `(${latin1.replace(/[\\()]/g, (c) => `\\${c}`)})`;
}

/** The sheet's text, top to bottom. */
function sheetLines(input: RecoverySheetInput): Line[] {
  const madeOn = DateTime.fromJSDate(input.now, { zone: input.timeZone }).toFormat("d MMM yyyy");
  const lines: Line[] = [];
  const add = (text: string, font: Font, size: number, gapBefore = 0) =>
    wrapText(text, font, size).forEach((t, i) => lines.push({ text: t, font, size, gapBefore: i === 0 ? gapBefore : 0 }));
  const heading = (text: string) => add(text, "bold", 13, 18);
  const body = (text: string, gapBefore = 4) => add(text, "regular", 11, gapBefore);

  add(`${input.appName} Recovery Sheet`, "bold", 20);
  body(`Made on ${madeOn}. Keep this sheet private.`, 6);

  heading("Your Account");
  body(`Login email: ${input.email}`);
  body(`App: ${input.appUrl}`, 2);

  heading("Your Recovery Key");
  add(input.recoveryKey, "mono", 16, 8);
  body(
    `The recovery key unlocks your patient names and phones on a new phone or computer. Only you have it: ${input.appName} can't see it or recover it. If you lose it and all your devices, your patient names are gone for good (your appointments and courses stay).`,
    10,
  );

  heading("Add a New Device");
  body("1. Open the app (address above) on the new phone or computer and log in.");
  body("2. Tap the person icon, then Account Settings.", 2);
  body('3. Tap "Add this device" and type the recovery key above.', 2);

  heading("Keep It Safe");
  body(
    "Keep this sheet where only you can open it: a password manager, a private iCloud Drive or Google Drive folder, or printed on paper. Not only on this phone. Anyone with this sheet and your password can read your patient names.",
  );
  return lines;
}

/** The recovery sheet as PDF bytes. */
export function buildRecoverySheet(input: RecoverySheetInput): Uint8Array {
  // The page's drawing instructions: each line at its place, from the top down.
  let y = PAGE_H - MARGIN;
  const ops: string[] = [];
  for (const line of sheetLines(input)) {
    y -= line.gapBefore + line.size * 1.3;
    ops.push(`BT ${FONT_REF[line.font]} ${line.size} Tf ${MARGIN} ${y.toFixed(1)} Td ${pdfString(line.text)} Tj ET`);
  }
  const content = ops.join("\n");

  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>`,
    font("Helvetica"),
    font("Helvetica-Bold"),
    font("Courier-Bold"),
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    `<< /Title ${pdfString(`${input.appName} Recovery Sheet`)} >>`,
  ];

  // Every character is Latin-1 (one byte), so string positions are byte positions.
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (ch) => ch.charCodeAt(0));
}
