/**
 * The emailed login code in tests (Revision 4 step 2). A password login from a new browser
 * stops at the code page; the code is read from where the test server's emails go:
 *   E2E_OUTBOX_DIR set → the server's STUDENTAL_SMTP_OUTBOX_DIR (.json files), else
 *   the local Mailpit (STUDENTAL_SMTP_HOST=127.0.0.1:54325 in .env.local; API on :54324).
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";

const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";
const CODE_SUBJECT = /^(\d+) (?:is your Studental login code|הוא קוד ההתחברות שלך ל-Studental)$/; // English or Hebrew

type Found = { code: string; at: number };

async function fromOutbox(dir: string, email: string, after: number): Promise<Found[]> {
  const files = await readdir(dir).catch(() => [] as string[]);
  const out: Found[] = [];
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    const at = Number(f.split("-")[0]);
    if (!(at >= after)) continue;
    const mail = JSON.parse(await readFile(path.join(dir, f), "utf8")) as { to: string; subject: string };
    const m = CODE_SUBJECT.exec(mail.subject);
    if (m && mail.to.toLowerCase() === email.toLowerCase()) out.push({ code: m[1], at });
  }
  return out;
}

async function fromMailpit(email: string, after: number): Promise<Found[]> {
  const url = `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=20`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const body = (await res.json()) as { messages?: { Subject: string; Created: string }[] };
  const out: Found[] = [];
  for (const m of body.messages ?? []) {
    const at = Date.parse(m.Created);
    const hit = CODE_SUBJECT.exec(m.Subject);
    if (hit && at >= after) out.push({ code: hit[1], at });
  }
  return out;
}

/** Subjects of every email to `email` since `after` (ms), from the outbox folder or Mailpit. */
export async function emailSubjects(email: string, after: number): Promise<string[]> {
  const dir = process.env.E2E_OUTBOX_DIR;
  if (dir) {
    const files = await readdir(dir).catch(() => [] as string[]);
    const out: string[] = [];
    for (const f of files) {
      if (!f.endsWith(".json") || !(Number(f.split("-")[0]) >= after - 1000)) continue;
      const mail = JSON.parse(await readFile(path.join(dir, f), "utf8")) as { to: string; subject: string };
      if (mail.to.toLowerCase() === email.toLowerCase()) out.push(mail.subject);
    }
    return out;
  }
  const url = `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=50`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const body = (await res.json()) as { messages?: { Subject: string; Created: string }[] };
  return (body.messages ?? []).filter((m) => Date.parse(m.Created) >= after - 1000).map((m) => m.Subject);
}

/** The newest login code emailed to `email` since `after` (ms). Waits for it to arrive. */
export async function readLoginCode(email: string, after: number): Promise<string> {
  let code = "";
  await expect(async () => {
    const dir = process.env.E2E_OUTBOX_DIR;
    const found = dir ? await fromOutbox(dir, email, after - 1000) : await fromMailpit(email, after - 1000);
    found.sort((a, b) => b.at - a.at);
    expect(found.length, `no login code email for ${email}`).toBeGreaterThan(0);
    code = found[0].code;
    expect(code).toHaveLength(appConfig.auth.loginCode.length);
  }).toPass({ timeout: 15_000 });
  return code;
}

const START_OVER_SUBJECT = "Your Studental Start Over code";
const START_OVER_CODE = /Your code: (\d+)/;

/** The newest Start Over code emailed to `email` since `after` (ms). It's in the email's text, not its subject. */
export async function readStartOverCode(email: string, after: number): Promise<string> {
  let code = "";
  await expect(async () => {
    const texts: { text: string; at: number }[] = [];
    const dir = process.env.E2E_OUTBOX_DIR;
    if (dir) {
      for (const f of await readdir(dir).catch(() => [] as string[])) {
        const at = Number(f.split("-")[0]);
        if (!f.endsWith(".json") || !(at >= after - 1000)) continue;
        const mail = JSON.parse(await readFile(path.join(dir, f), "utf8")) as { to: string; subject: string; text: string };
        if (mail.subject === START_OVER_SUBJECT && mail.to.toLowerCase() === email.toLowerCase()) texts.push({ text: mail.text, at });
      }
    } else {
      const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=20`);
      const found = res.ok ? ((await res.json()) as { messages?: { ID: string; Subject: string; Created: string }[] }) : {};
      for (const m of found.messages ?? []) {
        const at = Date.parse(m.Created);
        if (m.Subject !== START_OVER_SUBJECT || at < after - 1000) continue;
        const mail = (await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as { Text: string };
        texts.push({ text: mail.Text, at });
      }
    }
    texts.sort((a, b) => b.at - a.at);
    const hit = START_OVER_CODE.exec(texts[0]?.text ?? "");
    expect(hit, `no Start Over code email for ${email}`).not.toBeNull();
    code = hit![1];
    expect(code).toHaveLength(appConfig.auth.loginCode.length);
  }).toPass({ timeout: 15_000 });
  return code;
}

/** On the code page: type the emailed code and continue. */
export async function enterLoginCode(page: Page, email: string, sentAfter: number): Promise<void> {
  await expect(page).toHaveURL(/\/login\/code/);
  // The code page may be in English or Hebrew: find the field and button by their form roles.
  await page.locator('input[name="code"]').fill(await readLoginCode(email, sentAfter));
  await page.locator('form:has(input[name="code"]) button[type="submit"]').click();
}

/**
 * Email + password on the login page, then the emailed code if this browser gets asked for one
 * (a new browser always does; a trusted one doesn't). A refused login returns at once, error shown.
 */
export async function logInWithPassword(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  const started = Date.now();
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  // Either the login moves on (code page or Home), or it stays with an error (e.g. a wrong password).
  const left = page.waitForURL((u) => u.pathname !== "/login").then(() => true);
  const refused = page.locator("p[role=alert]").waitFor().then(() => false, () => true);
  if (!(await Promise.race([left, refused]))) return;
  if (new URL(page.url()).pathname === "/login/code") await enterLoginCode(page, email, started);
}
