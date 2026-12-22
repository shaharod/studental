/**
 * Offline changes (O2): changes made offline wait on the device, a sign says "N changes waiting to
 * send", they are sent by themselves when back online, and a change the server refuses says so
 * until dismissed. Logging out warns first and deletes them. One tab sends; the others follow.
 *
 * The engine tests put changes straight into the device's waiting list (what send() does
 * offline), so they don't depend on any screen; the last test makes the three real changes on
 * their screens (log a procedure, Approve / Decline a booking request, edit a patient's name with
 * sync on). Needs the offline helper (service worker): production build only; skipped on the dev
 * server.
 *
 * Before going offline, wait for the network to be quiet: a refresh that fails offline becomes a
 * full page load (the saved copy), which would close an open dialog.
 */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { randomBytes } from "node:crypto";
import { appConfig } from "../src/config/app.config";
import { COULD_NOT_SEND, logoutLosesChanges, SAVED_WILL_SEND, WAITING_TO_SEND, waitingToSend } from "../src/lib/form-messages";
import type { OutboxChange } from "../src/lib/offline/types";
import { lastChars } from "../src/lib/patients/sync-crypto";
import { APP_ROUTES } from "../src/lib/app-routes";
import { expectCurrentView, expectUnread, inboxLink, inboxPage, rowButton } from "./inbox";
import { closeWelcome } from "./welcome";

/** In the browser: the offline helper has a saved copy of this page. */
async function savedPage({ prefix, path }: { prefix: string; path: string }): Promise<boolean> {
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && (await (await caches.open(name)).match(path))) return true;
  }
  return false;
}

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
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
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
  // Let the page settle (the waiting change may be sent now): logging out in the middle of that
  // crashed the page in Chromium now and then (2026-12-22).
  await page.waitForLoadState("networkidle");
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

// ---------------------------------------------------------------------------
// The three screens
// ---------------------------------------------------------------------------

type Request = { title: string; appointmentId: string };

/** A user (logs in with email + PASSWORD) with free time and one waiting booking request per title, and a patient. */
async function userWithRequests(titles: string[]) {
  const { timeZone } = appConfig.calendar;
  const daysAhead = Math.ceil(appConfig.booking.minNoticeHours / 24) + 1;
  const duration = appConfig.appointment.defaultDurationMin;
  const admin = db();
  const email = `offline-write-${Date.now()}-${rand()}@test.local`;
  const { data: created, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: "Zola Tester", legal_version: appConfig.legal.version } });
  if (error) throw error;
  const userId = created.user.id;
  const { data: ws } = await admin.from("workspaces").select("id").eq("owner_user_id", userId).single();
  const workspaceId = ws!.id as string;
  const day = DateTime.now().setZone(timeZone).plus({ days: daysAhead }).set({ hour: 9, minute: 0, second: 0, millisecond: 0 });
  await admin.from("availability").insert({ workspace_id: workspaceId, user_id: userId, during: `[${day.toISO()},${day.plus({ hours: 2 * titles.length + 1 }).toISO()})` });
  const requests: Request[] = [];
  for (const [i, title] of titles.entries()) {
    const code = `${appConfig.patients.codePrefix}OW${Date.now()}${rand()}${i}`;
    const { data: patient } = await admin.from("patients").insert({ workspace_id: workspaceId, owner_user_id: userId, code }).select("id").single();
    const start = day.plus({ hours: 1 + 2 * i });
    const end = start.plus({ minutes: duration });
    const token = randomBytes(appConfig.booking.tokenBytes).toString("base64url");
    const { data: link } = await admin
      .from("booking_links")
      .insert({ workspace_id: workspaceId, owner_user_id: userId, patient_id: patient!.id, title, duration_min: duration, date_from: start.toISODate(), date_to: start.toISODate(), token })
      .select("id")
      .single();
    await admin.from("booking_link_windows").insert({ link_id: link!.id, during: `[${start.toISO()},${end.toISO()})` });
    const r = await admin.rpc("public_request_booking", { p_token: token, p_start: start.toISO() });
    expect(r.data).toBe("ok");
    const { data: appt } = await admin.from("appointments").select("id").eq("booking_link_id", link!.id).single();
    requests.push({ title, appointmentId: appt!.id as string });
  }
  // The patient whose name is edited offline.
  const code = `${appConfig.patients.codePrefix}OWP${Date.now()}${rand()}`;
  const { data: patient } = await admin.from("patients").insert({ workspace_id: workspaceId, owner_user_id: userId, code }).select("id").single();
  return { email, requests, patient: { code, id: patient!.id as string } };
}

async function turnOnSync(page: Page) {
  await page.getByRole("link", { name: "My Patients", exact: true }).click();
  await page.getByRole("link", { name: "turn on sync in Account Settings" }).click();
  await page.getByRole("button", { name: "Turn on sync" }).click();
  const dialog = page.getByRole("dialog", { name: "Sync across my devices" });
  const key = await dialog.getByLabel("Your recovery key").innerText();
  await dialog.getByRole("button", { name: "I saved it" }).click();
  const n = appConfig.patients.sync.confirmChars;
  await dialog.getByLabel(`Last ${n} characters`).fill(lastChars(key, n));
  await dialog.getByRole("button", { name: "Turn on sync" }).click();
  await expect(page.getByText("✓ Synced on this device")).toBeVisible({ timeout: 20_000 });
}

test("offline changes on the screens: log a procedure, approve and decline, edit a patient's name; all sent when back online", async ({ page, context }) => {
  const { email, requests, patient } = await userWithRequests(["Crown", "Bridge"]);
  const [crown, bridge] = requests;
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await closeWelcome(page);
  test.skip(!(await helperRunning(page)), "the offline helper runs only in a production build");

  const procedure = `Filling${Date.now()}${rand()}`;
  const requirementId = await addCourse(page, procedure, 3);
  const coursePath = new URL(page.url()).pathname;
  await turnOnSync(page);

  // Open both pages fully while online (the helper saves them as they are now); stay on the course.
  const patientPath = `/patients/${encodeURIComponent(patient.code)}`;
  await page.goto(patientPath);
  await expect(page.getByRole("button", { name: "Edit name and phone" })).toBeEnabled();
  await page.goto(coursePath);
  await expect(page.getByRole("progressbar", { name: `${procedure}: 0 of 3` })).toBeVisible();
  await page.waitForLoadState("networkidle");
  // The warm-up saves the Inbox page too (never opened here): wait until it's on the device.
  await expect.poll(() => page.evaluate(savedPage, { prefix: appConfig.offline.pageCachePrefix, path: APP_ROUTES.inbox }), { timeout: 30_000 }).toBe(true);

  await context.setOffline(true);
  await expect(page.locator("[role=status]", { hasText: /^Offline/ })).toBeVisible();

  // 1. Log a procedure: counted at once, marked "Waiting to send", its delete off.
  await page.getByRole("button", { name: `Log ${procedure}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Log", exact: true }).click();
  await expect(page.locator("p[role=status]", { hasText: SAVED_WILL_SEND })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: `${procedure}: 1 of 3` })).toBeVisible();
  await expect(page.locator("[role=status]", { hasText: waitingToSend(1) })).toBeVisible();
  await page.getByRole("button", { name: `Show done ${procedure}` }).click();
  await expect(page.getByRole("dialog")).toContainText(WAITING_TO_SEND);
  await expect(page.getByRole("dialog").getByRole("button", { name: new RegExp(`Delete logged ${procedure}`) })).toBeDisabled();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();

  // 2. Approve one request and decline the other: the reply is ready (WhatsApp); each message shows
  // its answer at once. Opened offline, they stay unread (no device-only state), so the count stays.
  // The Inbox page wasn't opened online: the warm-up saved it (and its messages) ahead of time.
  await inboxLink(page, 2).click();
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.inbox}(\\?|$)`));
  const list = inboxPage(page);
  await expectCurrentView(page, "Bookings");
  const waitingRows = rowButton(list, /^New booking request, Waiting/);
  await expect(waitingRows).toHaveCount(2);
  for (const [r, choice] of [
    [crown, "Approve"],
    [bridge, "Decline"],
  ] as const) {
    // Rows don't name the procedure: open each waiting one until it's this request.
    for (let i = 0; ; i++) {
      await waitingRows.nth(i).click();
      const procedure = list.locator("dd").filter({ hasText: new RegExp(`^(${crown.title}|${bridge.title})$`) });
      await expect(procedure).toHaveCount(1);
      if ((await procedure.textContent()) === r.title) break;
      await list.getByRole("button", { name: "Back to Inbox" }).click(); // phone: one part at a time
    }
    await list.getByRole("button", { name: choice, exact: true }).click();
    await expect(list.getByRole("status")).toHaveText(SAVED_WILL_SEND);
    await expect(list).toContainText(choice === "Approve" ? "Approved. Let the patient know:" : "Declined. Let the patient know:");
    expect(await list.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href")).toContain(appConfig.booking.whatsappUrl);
    await list.getByRole("button", { name: "Done" }).click();
  }
  await expect(waitingRows).toHaveCount(0);
  await expect(rowButton(list, /^New booking request, Approved, .*, unread$/)).toHaveCount(1);
  await expect(rowButton(list, /^New booking request, Declined, .*, unread$/)).toHaveCount(1);
  await expectUnread(page, 2);
  await expect(page.locator("[role=status]", { hasText: waitingToSend(3) })).toBeVisible();

  // 3. Edit the patient's name (sync on): saved here, waits for the sync.
  await page.goto(patientPath); // offline: the saved copy
  await page.getByRole("button", { name: "Edit name and phone" }).click();
  const edit = page.getByRole("dialog");
  await edit.getByLabel("Patient name").fill("Meredith Offline");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("p[role=status]", { hasText: SAVED_WILL_SEND })).toBeVisible();
  await expect(page.getByText("Meredith Offline").first()).toBeVisible();
  await expect(page.locator("[role=status]", { hasText: waitingToSend(4) })).toBeVisible();
  const appAlerts = page.locator("header [role=alert], main [role=alert]"); // (Next adds its own hidden alert elsewhere)
  await expect(appAlerts).toHaveCount(0); // no red sync error, nothing refused

  // Back online: everything is sent by itself and the sign goes away.
  await context.setOffline(false);
  await expect(page.locator("[role=status]", { hasText: /waiting to send/ })).toHaveCount(0, { timeout: 60_000 });
  await expect(appAlerts).toHaveCount(0);
  const admin = db();
  expect((await admin.from("appointments").select("status").eq("id", crown.appointmentId).single()).data!.status).toBe("scheduled");
  expect((await admin.from("appointments").select("id").eq("id", bridge.appointmentId).maybeSingle()).data).toBeNull();
  expect((await admin.from("log_entries").select("id").eq("requirement_id", requirementId)).data).toHaveLength(1);
  expect((await admin.from("patient_details").select("patient_id").eq("patient_id", patient.id).maybeSingle()).data).not.toBeNull();
  await page.goto(coursePath);
  await expect(page.getByRole("progressbar", { name: `${procedure}: 1 of 3` })).toBeVisible();
  await page.getByRole("button", { name: `Show done ${procedure}` }).click();
  await expect(page.getByRole("dialog")).not.toContainText(WAITING_TO_SEND);
  await expect(page.getByRole("dialog").getByRole("button", { name: new RegExp(`Delete logged ${procedure}`) })).toBeEnabled();
});
