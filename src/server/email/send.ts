/**
 * Sends an email from the app itself (L2: "New login to your account"). Sign-up confirmation and
 * password reset are NOT sent here: Supabase Auth sends those with its own SMTP settings.
 *
 * Where it goes, from the environment (secrets, never in the repo):
 *   STUDENTAL_SMTP_HOST, STUDENTAL_SMTP_PORT, STUDENTAL_SMTP_USER, STUDENTAL_SMTP_PASS, STUDENTAL_SMTP_FROM
 *     → a real SMTP server (production: Gmail with an app password).
 *   STUDENTAL_SMTP_OUTBOX_DIR → no sending: each email is written there as a .json file (local tests).
 *   neither → nothing is sent; a line in the server log says so.
 * Never throws: a failed email must not break a login.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { appConfig } from "@/config/app.config";

export type Email = { to: string; subject: string; text: string; html: string };

export async function sendEmail(email: Email): Promise<boolean> {
  const env = process.env;
  try {
    if (env.STUDENTAL_SMTP_HOST) {
      const port = Number(env.STUDENTAL_SMTP_PORT ?? "465");
      const transport = nodemailer.createTransport({
        host: env.STUDENTAL_SMTP_HOST,
        port,
        secure: port === 465,
        auth: env.STUDENTAL_SMTP_USER ? { user: env.STUDENTAL_SMTP_USER, pass: env.STUDENTAL_SMTP_PASS ?? "" } : undefined,
        connectionTimeout: appConfig.email.sendTimeoutMs,
        greetingTimeout: appConfig.email.sendTimeoutMs,
        socketTimeout: appConfig.email.sendTimeoutMs,
      });
      const address = env.STUDENTAL_SMTP_FROM ?? env.STUDENTAL_SMTP_USER ?? "";
      await transport.sendMail({ from: { name: appConfig.email.fromName, address }, ...email });
      return true;
    }
    if (env.STUDENTAL_SMTP_OUTBOX_DIR) {
      await mkdir(env.STUDENTAL_SMTP_OUTBOX_DIR, { recursive: true });
      const file = path.join(env.STUDENTAL_SMTP_OUTBOX_DIR, `${Date.now()}-${randomUUID()}.json`);
      await writeFile(file, JSON.stringify({ from: appConfig.email.fromName, ...email }, null, 2));
      return true;
    }
    console.info(`[email] not sent (no SMTP settings): "${email.subject}"`);
    return false;
  } catch (e) {
    console.error(`[email] sending "${email.subject}" failed:`, e instanceof Error ? e.message : e);
    return false;
  }
}
