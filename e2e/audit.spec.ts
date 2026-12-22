/**
 * L4: account events reach the audit log from the real login screens (migration 29 +
 * src/server/admin/audit.ts; the calls sit in the auth actions).
 *   - a wrong password → "login_failed" with only a hash of the email, no user
 *   - a login → "login" for that user; the browser gets an httpOnly id cookie (only its hash is
 *     logged); the very first login is not a "new device", another browser later is, the same
 *     browser again is not
 *   - Log out of all devices → "logout_all"
 * The audit log isn't reachable through the API, so it is read in the local database container.
 */
import { execFileSync } from "node:child_process";
import { expect, test, type Browser, type BrowserContext } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { emailHash } from "../src/lib/audit/meta";
import { logOut } from "./account";
import { db, visitorIp } from "./booking-link-setup";
import { closeWelcome } from "./welcome";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

type Row = { action: string; actor: string | null; meta: Record<string, unknown> };

/** The account rows of one user (or with one email hash), oldest first. */
function auditRows(where: string): Row[] {
  const out = execFileSync("docker", [
    "exec", "supabase_db_studental", "psql", "-U", "postgres", "-tA", "-c",
    `select json_build_object('action', action, 'actor', actor_user_id, 'meta', metadata)
       from public.audit_log where entity = 'account' and (${where}) order by id`,
  ]).toString().trim();
  return out ? out.split("\n").map((l) => JSON.parse(l) as Row) : [];
}

async function newBrowser(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": visitorIp() } });
}

async function logIn(context: BrowserContext, email: string, password: string) {
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  return page;
}

test("logins, failed logins and logout of all devices are in the audit log", async ({ browser }) => {
  const email = `audit-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`;
  const { data, error } = await db().auth.admin.createUser({
    email, password: PASSWORD, email_confirm: true, user_metadata: { first_name: "Miranda", last_name: "Bailey", legal_version: appConfig.legal.version },
  });
  if (error) throw error;
  const userId = data.user.id;

  // 1. Wrong password: no user, only the email's hash.
  const first = await newBrowser(browser);
  const failed = await logIn(first, email, PASSWORD + "-wrong");
  await expect(failed.locator("p[role=alert]")).toBeVisible();
  await expect.poll(() => auditRows(`metadata->>'email_hash' = '${emailHash(email)}'`).length).toBe(1);
  const [fail] = auditRows(`metadata->>'email_hash' = '${emailHash(email)}'`);
  expect(fail.action).toBe("login_failed");
  expect(fail.actor).toBeNull();
  expect(JSON.stringify(fail.meta)).not.toContain(email);

  // 2. First login ever: logged, browser id cookie set (httpOnly), not a "new device".
  const page = await logIn(first, email, PASSWORD);
  await closeWelcome(page);
  const cookie = (await first.cookies()).find((c) => c.name === appConfig.audit.deviceCookie);
  expect(cookie?.httpOnly).toBe(true);
  await expect.poll(() => auditRows(`actor_user_id = '${userId}'`).filter((r) => r.action === "login").length).toBe(1);
  let logins = auditRows(`actor_user_id = '${userId}'`).filter((r) => r.action === "login");
  expect(logins[0].meta.new_device).toBe(false);
  expect(logins[0].meta.device).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(logins[0].meta)).not.toContain(cookie!.value);

  // 3. Another browser: a new device.
  const second = await newBrowser(browser);
  await closeWelcome(await logIn(second, email, PASSWORD));
  await expect.poll(() => auditRows(`actor_user_id = '${userId}'`).filter((r) => r.action === "login").length).toBe(2);
  logins = auditRows(`actor_user_id = '${userId}'`).filter((r) => r.action === "login");
  expect(logins[1].meta.new_device).toBe(true);

  // 4. Log out of all devices.
  await page.waitForLoadState("networkidle");
  await logOut(page, "all devices");
  await expect(page).toHaveURL(/\/login/);
  await expect.poll(() => auditRows(`actor_user_id = '${userId}' and action = 'logout_all'`).length).toBe(1);

  // 5. The first browser again (its id cookie survives logging out): not a new device.
  await closeWelcome(await logIn(first, email, PASSWORD));
  await expect.poll(() => auditRows(`actor_user_id = '${userId}'`).filter((r) => r.action === "login").length).toBe(3);
  logins = auditRows(`actor_user_id = '${userId}'`).filter((r) => r.action === "login");
  expect(logins[2].meta.new_device).toBe(false);

  await first.close();
  await second.close();
});
