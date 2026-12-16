/**
 * Offline changes (O2): changes made offline wait on the device, a sign says "N changes waiting to
 * send", they are sent by themselves when back online, and a change the server refuses says so
 * until dismissed. Logging out warns first and deletes them. One tab sends; the others follow.
 *
 * The engine part puts changes straight into the device's waiting list (what send() does
 * offline), so it doesn't depend on any screen. Needs the offline helper (service worker):
 * production build only; skipped on the dev server.
 */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { appConfig } from "../src/config/app.config";
import { COULD_NOT_SEND, logoutLosesChanges, waitingToSend } from "../src/lib/form-messages";
import type { OutboxChange } from "../src/lib/offline/types";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { outboxDbName } = appConfig.offline;
const REMEMBER_KEY = "studental-outbox"; // where the engine remembers its database + user (outbox-logout.ts)
const NO_REQUEST = "00000000-0000-4000-8000-000000000000";
const rand = () => Math.floor(Math.random() * 250) + 1;
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

async function signUp(page: Page, name: string) {
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`offline-write-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`, ${name}!$`) })).toBeVisible();
}

/** True once the offline helper controls the page (false on the dev server). */
async function helperRunning(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const ready = navigator.serviceWorker.ready.then(() => true);
    const late = new Promise<boolean>((r) => setTimeout(() => r(false), 8_000));
    if (!(await Promise.race([ready, late]))) return false;
    if (navigator.serviceWorker.controller) return true;
    return new Promise<boolean>((r) => {
      navigator.serviceWorker.addEventListener("controllerchange", () => r(true));
      setTimeout(() => r(!!navigator.serviceWorker.controller), 5_000);
    });
  });
}

/** A course with one requirement; returns the requirement's id (for a logProcedure change). */
async function addCourse(page: Page, procedure: string, count: number): Promise<string> {
  await page.getByRole("link", { name: "Courses", exact: true }).click();
  await page.getByRole("button", { name: "+ Add Course" }).click();
  await page.getByRole("dialog").getByLabel("Course name").fill("Offline Course");
  await page.getByRole("dialog").getByRole("button", { name: "Add Course" }).click();
  await expect(page.getByRole("heading", { name: "Offline Course" })).toBeVisible();
  await page.getByRole("button", { name: "+ Add Requirement" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Procedure").fill(procedure);
  await dialog.getByLabel("How many").fill(String(count));
  await dialog.getByText("Either", { exact: true }).click();
  await dialog.getByRole("button", { name: "Add Requirement" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Requirement added.");
  const { data, error } = await db().from("requirements").select("id").eq("procedure", procedure).single();
  expect(error).toBeNull();
  return data!.id as string;
}

const logChange = (requirementId: string): OutboxChange => ({
  kind: "logProcedure",
  entryId: crypto.randomUUID(),
  requirementId,
  performedOn: new Date().toISOString().slice(0, 10),
  asRole: "main",
});

/** Puts a change straight into the waiting list (as send() does offline). userId: this user's unless given. */
async function putItem(page: Page, label: string, change: OutboxChange, opts: { userId?: string } = {}) {
  await page.evaluate(
    async ({ key, label, change, userId }) => {
      const r = JSON.parse(localStorage.getItem(key)!) as { dbName: string; userId: string };
      const d = await new Promise<IDBDatabase>((res, rej) => {
        const q = indexedDB.open(r.dbName, 1);
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      });
      const id = crypto.randomUUID();
      await new Promise<void>((res) => {
        const tx = d.transaction("items", "readwrite");
        tx.objectStore("items").put({ userId: userId ?? r.userId, id, item: { id, createdAt: Date.now(), label, change } });
        tx.oncomplete = () => res();
      });
      d.close();
    },
    { key: REMEMBER_KEY, label, change, userId: opts.userId },
  );
}

/** How many changes wait in the device's list (every user, or one). */
async function itemsOnDevice(page: Page, userId?: string): Promise<number> {
  return page.evaluate(
    async ({ dbName, userId }) => {
      const d = await new Promise<IDBDatabase>((res) => {
        const q = indexedDB.open(dbName, 1);
        q.onsuccess = () => res(q.result);
      });
      const n = await new Promise<number>((res) => {
        const store = d.transaction("items").objectStore("items");
        const q = userId ? store.index("userId").count(userId) : store.count();
        q.onsuccess = () => res(q.result);
      });
      d.close();
      return n;
    },
    { dbName: outboxDbName, userId },
  );
}

/** Server actions fail (as with the server down), page loads still work. */
async function blockActions(context: BrowserContext) {
  await context.route("**/*", (route) => (route.request().headers()["next-action"] ? route.abort() : route.continue()));
}

const sign = (page: Page, n: number) => page.locator("[role=status]", { hasText: waitingToSend(n) });
const anySign = (page: Page) => page.locator("[role=status]", { hasText: /waiting to send/ });
const failureFor = (page: Page, label: string) => page.locator("[role=alert]", { hasText: `${COULD_NOT_SEND}: ${label}.` });

test("offline changes: the sign, the logout warning, sent when back online, a refused one shown until OK", async ({ page, context }) => {
  await signUp(page, "Wanda");
  const procedure = `Probe${Date.now()}${rand()}`;
  const requirementId = await addCourse(page, procedure, 3);
  test.skip(!(await helperRunning(page)), "the offline helper runs only in a production build");
  await page.reload(); // the helper saves this page
  const coursePage = page.url();

  // Offline: two changes wait (the server will take one and refuse the other), and one of another user.
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("[role=status]", { hasText: /^Offline/ })).toBeVisible();
  const other = crypto.randomUUID();
  await putItem(page, "Log: Probe", logChange(requirementId));
  await putItem(page, "Approve: Nothing", { kind: "approveRequest", appointmentId: NO_REQUEST });
  await putItem(page, "Someone else's", { kind: "declineRequest", appointmentId: NO_REQUEST }, { userId: other });
  await page.reload();
  // The sign joins the Offline bar, and counts only this user's changes.
  await expect(page.locator("[role=status]", { hasText: new RegExp(`^Offline, last updated .* · ${waitingToSend(2)}$`) })).toBeVisible();

  // Log Out warns; Cancel keeps everything.
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Log Out" }).click();
  const out = page.getByRole("dialog", { name: "Log out of this device?" });
  await expect(out).toContainText(logoutLosesChanges(2));
  await out.getByRole("button", { name: "Cancel" }).click();
  await expect(sign(page, 2)).toBeVisible();

  // Back online: sent by themselves, the sign goes away, the page shows the logged procedure.
  await context.setOffline(false);
  await expect(anySign(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole("progressbar", { name: `${procedure}: 1 of 3` })).toBeVisible({ timeout: 10_000 });
  expect(await itemsOnDevice(page, other)).toBe(1); // another user's change is never sent
  expect(await itemsOnDevice(page)).toBe(1);

  // The refused one says so, also after a reload, until OK.
  const failure = failureFor(page, "Approve: Nothing");
  await expect(failure).toBeVisible();
  await page.reload();
  await expect(failure).toBeVisible();
  await failure.getByRole("button", { name: "OK" }).click();
  await expect(failure).toHaveCount(0);
  await page.goto(coursePage);
  await expect(page.getByRole("progressbar", { name: `${procedure}: 1 of 3` })).toBeVisible(); // logged once
  await expect(failure).toHaveCount(0);
});

test("offline changes: Log out of all devices warns too, and logging out deletes them", async ({ page, context }) => {
  await signUp(page, "Xavier");
  test.skip(!(await helperRunning(page)), "the offline helper runs only in a production build");
  await blockActions(context);
  await putItem(page, "Approve: Nothing", { kind: "approveRequest", appointmentId: NO_REQUEST });
  await page.reload();
  await expect(sign(page, 1)).toBeVisible();

  // Account Settings is outside the app frame: the count comes from the device.
  await page.goto("/account");
  await page.getByRole("button", { name: "Log out of all devices" }).click();
  const all = page.getByRole("dialog", { name: "Log out of all devices?" });
  await expect(all).toContainText(logoutLosesChanges(1));
  await context.unroute("**/*");
  await all.getByRole("button", { name: "Log out everywhere" }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await itemsOnDevice(page)).toBe(0);
});

test("offline changes: two tabs, one sends, both follow", async ({ page, context }) => {
  await signUp(page, "Yara");
  test.skip(!(await helperRunning(page)), "the offline helper runs only in a production build");
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByRole("heading", { name: /, Yara!$/ })).toBeVisible();

  // The server "down" for changes: the change waits in both tabs.
  await blockActions(context);
  await putItem(page, "Decline: Nothing", { kind: "declineRequest", appointmentId: NO_REQUEST });
  await Promise.all([page.reload(), second.reload()]);
  await expect(sign(page, 1)).toBeVisible();
  await expect(sign(second, 1)).toBeVisible();

  // Count the sends of this change that reached the server.
  let reached = 0;
  context.on("requestfinished", (req) => {
    if (req.headers()["next-action"] && (req.postData() ?? "").includes(NO_REQUEST)) reached++;
  });
  await context.unroute("**/*");
  // Both tabs come back (their next check) and only one sends; both show the refusal, the sign goes.
  for (const p of [page, second]) {
    await expect(failureFor(p, "Decline: Nothing")).toBeVisible({ timeout: 45_000 });
    await expect(anySign(p)).toHaveCount(0);
  }
  await page.waitForTimeout(2_000); // a second sender would have sent by now
  expect(reached).toBe(1);

  // OK in one tab clears it in the other on its next look (it's gone from the device).
  await failureFor(page, "Decline: Nothing").getByRole("button", { name: "OK" }).click();
  await second.reload();
  await expect(failureFor(second, "Decline: Nothing")).toHaveCount(0);
});
