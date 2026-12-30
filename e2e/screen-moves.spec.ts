/**
 * Changes of screen (redesign 2): every one fades (it doesn't load the page anew), in English and in Hebrew,
 * also the Inbox, Account Settings, its screens and the browser's own Back; with Reduce Motion nothing does.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { APP_ROUTES } from "../src/lib/app-routes";
import { CONSENT_FIELD } from "../src/lib/auth/account-constants";
import { getMessages } from "../src/lib/i18n/messages";
import { rand, visitorIp } from "./booking-link-setup";

const { tabFadeMs } = appConfig.nav;
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

/** What each change did: how long its new parts took, and where the box they are drawn in starts. */
type Seen = { ms: number[]; boxLeft: string; boxRight: string };

async function start(browser: Browser, lang: "en" | "he", reducedMotion: "reduce" | "no-preference" = "no-preference"): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: lang === "he" ? "he-IL" : "en-GB",
    reducedMotion,
    extraHTTPHeaders: { "accept-language": lang, "x-forwarded-for": visitorIp() },
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const seen: Seen[] = [];
    Object.assign(window, { seen });
    const real = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const t = real(update);
      void t.ready.then(() => {
        const box = getComputedStyle(document.documentElement, "::view-transition");
        const one: Seen = { ms: [], boxLeft: box.left, boxRight: box.right };
        for (const a of document.getAnimations() as CSSAnimation[]) {
          const part = (a.effect as KeyframeEffect).pseudoElement ?? "";
          if (!part.startsWith("::view-transition-new")) continue;
          one.ms.push(Number(a.effect!.getTiming().duration));
        }
        seen.push(one);
      }, () => {});
      return t;
    };
  });
  await page.goto("/signup");
  await page.locator('input[name="firstName"]').fill("Meredith");
  await page.locator('input[name="lastName"]').fill("Grey");
  await page.locator('input[name="email"]').fill(`moves-${Date.now()}-${rand()}@test.local`);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator(`input[name="${CONSENT_FIELD}"]`).check();
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((u) => u.pathname === APP_ROUTES.home);
  await page.goto(APP_ROUTES.patients); // past the welcome window
  await page.waitForLoadState("networkidle");
  return page;
}

async function step(page: Page, tap: () => Promise<unknown>, path: string): Promise<Seen> {
  await page.evaluate(() => void ((window as unknown as { seen: Seen[] }).seen.length = 0));
  await tap();
  await page.waitForURL((u) => u.pathname === path);
  const read = () => page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
  await expect.poll(async () => (await read()).length).toBeGreaterThan(0);
  await page.waitForFunction(() => !document.documentElement.matches(":active-view-transition"));
  return (await read())[0];
}

/** From now on every part that fades in by itself (browser Back) is noted. */
async function countArrivals(page: Page) {
  await page.evaluate(() => {
    const arrived: string[] = [];
    Object.assign(window, { arrived });
    document.addEventListener("animationstart", (e) => {
      if (e.animationName === "sd-arrive") arrived.push((e.target as Element).classList.contains("sd-list-pane") ? "list" : "page");
    });
  });
}

/** Browser Back to `path`: exactly one part fades in, and it is over after that. */
async function backFades(page: Page, path: string, part: "list" | "page") {
  const read = () => page.evaluate(() => (window as unknown as { arrived: string[] }).arrived);
  await page.evaluate(() => void ((window as unknown as { arrived: string[] }).arrived.length = 0));
  await page.goBack();
  await page.waitForURL((u) => u.pathname === path);
  await expect.poll(async () => (await read()).length).toBe(1);
  await expect(page.locator(".sd-arrive")).toHaveCount(0);
  expect(await read()).toEqual([part]);
}

for (const lang of ["en", "he"] as const) {
  test(`${lang}: every change of screen fades; the page never loads anew`, async ({ browser }) => {
    const T = getMessages(lang, null);
    const page = await start(browser, lang);
    let loads = 0;
    page.on("request", (r) => (loads += r.isNavigationRequest() ? 1 : 0));
    const expectFade = (s: Seen) => {
      expect(s.ms).toContain(tabFadeMs);
      // Drawn where it stands, in Hebrew too: the box (0 wide, React) starts at the left edge.
      expect(s.boxLeft).toBe("0px");
      expect(s.boxRight).not.toBe("0px");
    };

    expectFade(await step(page, () => page.getByRole("link", { name: T.nav.tabs.calendar, exact: true }).click(), APP_ROUTES.calendar));
    expectFade(await step(page, () => page.locator(`a[href^="${APP_ROUTES.inbox}"]:visible`).click(), APP_ROUTES.inbox));
    expectFade(await step(page, () => page.locator(`main a[href="${APP_ROUTES.calendar}"]:visible`).click(), APP_ROUTES.calendar));
    await page.getByRole("button", { name: T.nav.account }).click();
    expectFade(await step(page, () => page.locator(`[role=menu] a[href^="${APP_ROUTES.account}"]`).click(), APP_ROUTES.account));
    expectFade(await step(page, () => page.locator(`main a[href^="${APP_ROUTES.accountDevices}"]:visible`).click(), APP_ROUTES.accountDevices));
    expectFade(await step(page, () => page.locator(`main a[href^="${APP_ROUTES.account}"]:visible`).first().click(), APP_ROUTES.account));
    // The browser's own Back: what arrives fades in by itself. On a phone also the list, only hidden meanwhile.
    await countArrivals(page);
    await backFades(page, APP_ROUTES.accountDevices, "page");
    await backFades(page, APP_ROUTES.account, "list");
    expect(loads).toBe(0);
    await page.context().close();
  });
}

for (const [name, size, part] of [
  ["phone: the list fades in", { width: 390, height: 844 }, "list"],
  ["computer: the list stays, what is next to it fades in", { width: 1280, height: 800 }, "page"],
] as const) {
  test(`browser Back from a patient, a course and an account screen, ${name}`, async ({ browser }) => {
    const page = await start(browser, "en");
    const dialog = page.getByRole("dialog");
    await page.getByRole("button", { name: "Add Patient", exact: true }).click();
    await dialog.getByLabel("Patient name").fill("Denny Duquette");
    await dialog.getByLabel("Phone").fill("050-5559876");
    await dialog.getByRole("button", { name: "Add Patient", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Denny Duquette" })).toBeVisible();
    await page.goto(APP_ROUTES.courses);
    await page.getByRole("button", { name: "Add Course" }).click();
    await dialog.getByLabel("Course name").fill("Operative 4");
    await dialog.getByRole("button", { name: "Add Course" }).click();
    await expect(dialog).toBeHidden();

    await page.setViewportSize(size);
    for (const [list, item] of [
      [APP_ROUTES.patients, `main a[href^="${APP_ROUTES.patients}/"]:visible`],
      [APP_ROUTES.courses, `main a[href^="${APP_ROUTES.courses}/"]:visible`],
      [APP_ROUTES.account, `main a[href^="${APP_ROUTES.accountDevices}"]:visible`],
    ]) {
      await page.goto(list);
      await page.waitForLoadState("networkidle");
      await page.locator(item).first().click();
      await page.waitForURL((u) => u.pathname.startsWith(`${list}/`));
      await page.waitForLoadState("networkidle");
      await countArrivals(page);
      await backFades(page, list, part);
    }
    await page.context().close();
  });
}

test("Reduce Motion: the screen changes at once", async ({ browser }) => {
  const page = await start(browser, "en", "reduce");
  const s = await step(page, () => page.locator(`a[href^="${APP_ROUTES.inbox}"]:visible`).click(), APP_ROUTES.inbox);
  expect(s.ms).toEqual([]);
  await page.context().close();
});
