/**
 * Push notifications (N1): the Notifications row on Account Settings → This Device.
 * Needs a PRODUCTION build (the service worker exists only there), e.g.:
 *   npx next build && npx next start -p 3132 ; E2E_PORT=3132 npx playwright test e2e/push.spec.ts
 * Headless Chromium has no push service, so PushManager.subscribe is replaced by a fake that
 * returns a made-up subscription (kept in localStorage so a reload still finds it). The server
 * part is real: the test checks push_subscriptions with the admin key.
 */
import { devices, expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { appConfig } from "../src/config/app.config";
import { NOTIFICATION_NOTES, NOTIFICATIONS_HINT } from "../src/components/push/notifications-text";
import { logOut, openSettingsScreen } from "./account";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

/** Replace the browser's push service with a fake one (runs before the page's own code). */
async function fakePush(context: BrowserContext) {
  await context.grantPermissions(["notifications"]);
  await context.addInitScript(() => {
    // Headless Chromium says "denied" even with the permission granted: say "granted".
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
    Notification.requestPermission = async () => "granted";
    const SLOT = "e2e-fake-push-endpoint";
    const make = (endpoint: string) => ({
      endpoint,
      expirationTime: null,
      options: { userVisibleOnly: true },
      toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh: "e2e-p256dh", auth: "e2e-auth" } }),
      unsubscribe: async () => {
        localStorage.removeItem(SLOT);
        return true;
      },
      getKey: () => null,
    });
    PushManager.prototype.subscribe = async function () {
      const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-${crypto.randomUUID()}`;
      localStorage.setItem(SLOT, endpoint);
      return make(endpoint) as unknown as PushSubscription;
    };
    PushManager.prototype.getSubscription = async function () {
      const endpoint = localStorage.getItem(SLOT);
      return (endpoint ? make(endpoint) : null) as unknown as PushSubscription | null;
    };
  });
}

const fakeEndpoint = (page: Page) => page.evaluate(() => localStorage.getItem("e2e-fake-push-endpoint"));

async function onServer(endpoint: string): Promise<string | null> {
  const { data, error } = await db().from("push_subscriptions").select("user_id").eq("endpoint", endpoint).maybeSingle();
  expect(error).toBeNull();
  return data?.user_id ?? null;
}

async function signUp(page: Page, name: string) {
  const email = `${name.toLowerCase()}-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`, ${name}!$`) })).toBeVisible();
  return email;
}

const toggle = (page: Page) => page.getByRole("switch", { name: "Notifications" });

/** Wait until the service worker runs (it registers on the first page load of a built app). */
async function swReady(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
}

test("turn on, still on after a reload, turn off; no patient needed", async ({ page, context }) => {
  await fakePush(context);
  await signUp(page, "Pia"); // a new person: no patients at all
  await swReady(page);
  await openSettingsScreen(page, "This Device");
  await expect(page.getByText(NOTIFICATIONS_HINT)).toBeVisible();
  await expect(toggle(page)).toHaveAttribute("aria-checked", "false");

  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
  const endpoint = (await fakeEndpoint(page))!;
  expect(await onServer(endpoint)).not.toBeNull();

  await page.reload();
  await expect(toggle(page)).toHaveAttribute("aria-checked", "true");

  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
  await expect.poll(() => onServer(endpoint)).toBeNull();
  expect(await fakeEndpoint(page)).toBeNull();
});

for (const where of ["this device", "all devices"] as const) {
  test(`Log out (${where}) turns notifications off first`, async ({ page, context }) => {
    await fakePush(context);
    await signUp(page, "Lou");
    await swReady(page);
    await openSettingsScreen(page, "This Device");
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
    const endpoint = (await fakeEndpoint(page))!;
    await page.goto("/");
    await logOut(page, where);
    await expect(page).toHaveURL(/\/login/);
    expect(await onServer(endpoint)).toBeNull();
    expect(await fakeEndpoint(page)).toBeNull();
  });
}

test("another person on this device: the first person's notifications turn off", async ({ page, context }) => {
  await fakePush(context);
  await signUp(page, "Ann");
  await swReady(page);
  await openSettingsScreen(page, "This Device");
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
  const endpoint = (await fakeEndpoint(page))!;

  // The session ends without Log out (e.g. it ran out), then someone else logs in here.
  await context.clearCookies();
  await signUp(page, "Ben");
  await expect.poll(() => onServer(endpoint)).toBeNull();
  await expect.poll(() => fakeEndpoint(page)).toBeNull();
  // Ben's own row starts off.
  await openSettingsScreen(page, "This Device");
  await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
});

test("iPhone in the browser (not installed): a note instead of the switch", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["iPhone 14"] });
  const page = await context.newPage();
  await signUp(page, "Ivy");
  await openSettingsScreen(page, "This Device");
  await expect(page.getByText(NOTIFICATION_NOTES["ios-browser"]!)).toBeVisible();
  await expect(toggle(page)).toHaveCount(0);
  await context.close();
});
