/**
 * Read-only offline (O1): with no connection the app opens and shows the last copy, with the
 * "Offline" bar; actions that need the server say "Needs internet"; logout wipes
 * the copy. The offline helper (service worker) runs only in a production build: on the dev
 * server these tests are skipped.
 */
import { expect, test, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { NEEDS_INTERNET } from "../src/lib/form-messages";
import { logOut } from "./account";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

const MAIN_PAGES = ["/", "/calendar", "/patients", "/courses", "/inbox"];

/** True once the offline helper controls the page (false on the dev server, where it never starts). */
async function helperRunning(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const ready = navigator.serviceWorker.ready.then(() => true);
    const late = new Promise<boolean>((r) => setTimeout(() => r(false), 8_000));
    if (!(await Promise.race([ready, late]))) return false;
    if (navigator.serviceWorker.controller) return true;
    // First visit: the helper takes over this page after it activates (clients.claim).
    return new Promise<boolean>((r) => {
      navigator.serviceWorker.addEventListener("controllerchange", () => r(true));
      setTimeout(() => r(!!navigator.serviceWorker.controller), 5_000);
    });
  });
}

/** Paths of the pages saved on this device. */
async function savedPages(page: Page): Promise<string[]> {
  return page.evaluate(async (prefix) => {
    const paths: string[] = [];
    for (const name of await caches.keys()) {
      if (!name.startsWith(prefix)) continue;
      for (const req of await (await caches.open(name)).keys()) paths.push(new URL(req.url).pathname);
    }
    return paths;
  }, appConfig.offline.pageCachePrefix);
}

/** The saved copy of one page, as text ("" if none). */
async function savedText(page: Page, path: string): Promise<string> {
  return page.evaluate(
    async ({ prefix, path }) => {
      for (const name of await caches.keys()) {
        if (!name.startsWith(prefix)) continue;
        const hit = await (await caches.open(name)).match(path);
        if (hit) return hit.text();
      }
      return "";
    },
    { prefix: appConfig.offline.pageCachePrefix, path },
  );
}

async function signUp(page: Page, name: string) {
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`offline-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+$/ })).toBeVisible();
}

test("offline: the app opens with the last copy, actions need internet, logout wipes it", async ({ page, context }) => {
  await signUp(page, "Olive");

  // Something to recognise offline: a course.
  await page.getByRole("link", { name: "Courses", exact: true }).click();
  await page.getByRole("button", { name: "Add Course" }).click();
  await page.getByRole("dialog").getByLabel("Course name").fill("Endodontics");
  await page.getByRole("dialog").getByRole("button", { name: "Add Course" }).click();
  await expect(page.getByRole("heading", { name: "Endodontics" })).toBeVisible();
  // A second course whose page is never opened: it must still open offline (the warm-up saves it).
  await page.getByRole("link", { name: "Courses", exact: true }).click();
  await page.getByRole("button", { name: "Add Course" }).click();
  await page.getByRole("dialog").getByLabel("Course name").fill("Prosthodontics");
  await page.getByRole("dialog").getByRole("button", { name: "Add Course" }).click();
  await expect(page.getByRole("heading", { name: "Prosthodontics" })).toBeVisible();
  const prosthoPath = new URL(page.url()).pathname;
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("region", { name: "Ongoing Courses" })).toContainText("Endodontics");

  test.skip(!(await helperRunning(page)), "the offline helper runs only in a production build");

  // Adding a course opens its page: forget any copy of it, so only the warm-up can save it.
  await page.evaluate(
    async ({ prefix, path }) => {
      for (const name of await caches.keys()) if (name.startsWith(prefix)) await (await caches.open(name)).delete(path);
    },
    { prefix: appConfig.offline.pageCachePrefix, path: prosthoPath },
  );
  // The warm-up saves the main pages (with the course in them; the Inbox page too) and every course page while online.
  await page.reload();
  await expect.poll(async () => (await savedPages(page)).sort(), { timeout: 30_000 }).toEqual(expect.arrayContaining(MAIN_PAGES));
  // The first warm-up (at sign-up) saved Courses before the course existed: wait for the fresh copy.
  await expect
    .poll(() => savedText(page, "/courses"), { timeout: 30_000 })
    .toContain("Prosthodontics");
  await expect.poll(() => savedText(page, prosthoPath), { timeout: 30_000 }).toContain("Prosthodontics");

  // No connection: the app still opens, with the bar.
  await context.setOffline(true);
  await page.reload();
  const bar = page.locator("[role=status]", { hasText: appConfig.offline.showDetails ? /^Offline, last updated/ : /^Offline$/ });
  await expect(bar).toBeVisible();
  await expect(page.getByRole("region", { name: "Ongoing Courses" })).toContainText("Endodontics");

  // The tabs work offline.
  await page.getByRole("link", { name: "Courses", exact: true }).click();
  await expect(page.getByText("Endodontics").first()).toBeVisible();
  await expect(bar).toBeVisible();
  // Adding a course needs the server.
  const add = page.getByRole("button", { name: /Add Course/ });
  await expect(add).toBeDisabled();
  await expect(add).toHaveAttribute("title", new RegExp(NEEDS_INTERNET));

  // Its page was saved too, and a page that was never saved says so inside the app.
  await page.goto(prosthoPath);
  await expect(page.getByRole("heading", { name: "Prosthodontics" })).toBeVisible();
  await page.goto("/courses/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("Not saved on this device yet")).toBeVisible();
  await page.getByRole("link", { name: "Home", exact: true }).first().click();

  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(page.locator(".fc")).toBeVisible();
  await expect(bar).toBeVisible();

  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await expect(page.getByRole("heading", { name: "My Patients" })).toBeVisible();
  await expect(bar).toBeVisible();

  // Back online: the bar goes away by itself.
  await context.setOffline(false);
  await expect(bar).toBeHidden({ timeout: (appConfig.offline.recheckSec + 10) * 1000 });

  // Logout wipes the saved pages and data.
  await logOut(page, "this device");
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  await expect.poll(() => savedPages(page)).toEqual([]);
  const dbs = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(dbs).not.toContain(appConfig.offline.localDbName);

  // And with no connection, the app shows no data any more.
  await context.setOffline(true);
  await page.goto("/courses").catch(() => {});
  await expect(page.getByText("Endodontics")).toHaveCount(0);
  await context.setOffline(false);
});
