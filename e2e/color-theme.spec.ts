/**
 * Color Theme (redesign 2): a palette picked in Account Settings recolors the app at once, stays after a
 * reload, follows the account to a second device, and that device's login page keeps it after logging out.
 * Also here: switching tabs shows the right page and title (they fade into each other).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { getMessages } from "../src/lib/i18n/messages";
import { logOut } from "./account";
import { rand, visitorIp } from "./booking-link-setup";
import { enterLoginCode } from "./login-code";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { palettes, defaultPalette } = appConfig.appearance;
const T = getMessages("en", null).settings.colorTheme;
const picked = palettes.find((p) => p.id !== defaultPalette)!;

async function device(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": visitorIp() } });
  return context.newPage();
}
const expectPalette = async (page: Page, id: string) => {
  await expect(page.locator("html")).toHaveAttribute("data-palette", id, { timeout: 15_000 });
};

async function signUp(page: Page): Promise<string> {
  const email = `theme-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Meredith");
  await page.getByLabel("Last name").fill("Grey");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  return email;
}

test("a palette recolors the app, stays, and follows the account to a second device and its login page", async ({ browser }) => {
  const one = await device(browser);
  const email = await signUp(one);
  await expectPalette(one, defaultPalette);

  await one.goto("/account");
  await one.getByRole("link", { name: T.title }).click();
  await expect(one.getByRole("radio", { name: T.names[defaultPalette], exact: true })).toBeChecked();
  await expect(one.getByRole("radio")).toHaveCount(palettes.length);
  const saved = one.waitForResponse((r) => r.request().method() === "POST");
  await one.getByRole("radio", { name: T.names[picked.id], exact: true }).click();
  await expectPalette(one, picked.id);
  await expect(one.locator('meta[name="theme-color"]')).toHaveAttribute("content", picked.page);
  await saved;
  await one.reload();
  await expectPalette(one, picked.id);
  await expect(one.getByRole("radio", { name: T.names[picked.id], exact: true })).toBeChecked();

  const two = await device(browser);
  await two.goto("/login");
  await expectPalette(two, defaultPalette); // a new device
  await two.getByLabel("Email").fill(email);
  await two.getByLabel("Password").fill(PASSWORD);
  const started = Date.now();
  await two.getByRole("button", { name: "Log in", exact: true }).click();
  await enterLoginCode(two, email, started);
  await two.waitForURL((u) => !u.pathname.startsWith("/login"));
  await expectPalette(two, picked.id);
  await two.goto("/");
  await logOut(two, "this device");
  await expect(two).toHaveURL(/\/login/);
  await expectPalette(two, picked.id);

  await one.context().close();
  await two.context().close();
});

test("tabs: each shows its page and title; the old page is gone after the fade", async ({ browser }) => {
  const page = await device(browser);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signUp(page);
  const tab = (name: string) => page.getByRole("navigation").getByRole("link", { name, exact: true });
  for (const [name, title] of [["Patients", "My Patients"], ["Courses", "My Courses"], ["Calendar", /\d{4}$/], ["Home", /^Good \w+$/]] as const) {
    await tab(name).click();
    await expect(tab(name)).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  }
  expect(errors).toEqual([]);
  await page.context().close();
});

test("offline: an old saved page doesn't bring the old palette back", async ({ browser }) => {
  const page = await device(browser);
  await signUp(page);
  const cachedCourses = () =>
    page.evaluate(async (prefix) => {
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && (await (await caches.open(name)).match("/courses"))) return true;
      }
      return false;
    }, appConfig.offline.pageCachePrefix);
  const cookie = async () => (await page.context().cookies()).find((c) => c.name === appConfig.appearance.paletteCookie)?.value;
  const helper = await page.evaluate(() =>
    Promise.race([navigator.serviceWorker?.ready.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 8_000))]),
  );
  test.skip(!helper, "the offline helper runs only in a production build");
  await page.reload();
  await expect.poll(cachedCourses, { timeout: 30_000 }).toBe(true); // My Courses, saved in the default palette

  await page.goto("/account/color-theme");
  await page.getByRole("radio", { name: T.names[picked.id], exact: true }).click();
  await expect.poll(cookie).toBe(picked.id); // the choice is saved
  await page.context().setOffline(true);
  await page.goto("/courses");
  await expect(page.locator("[role=status]", { hasText: /^Offline/ })).toBeVisible();
  await expectPalette(page, picked.id);
  expect(await cookie()).toBe(picked.id);
  await page.context().close();
});
